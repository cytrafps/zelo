import { MenuView } from '@expo/ui/community/menu';
import { SymbolView } from 'expo-symbols';
import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Image, Linking, PanResponder, Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { getWeather, type Avoid, type Parking, type Report, type Vehicle, type Vigilance } from '@/api/zelo';
import { useNow } from '@/hooks/use-now';
import { useEnergyPrice, type EnergySource } from '@/hooks/use-energy-price';
import { useStored } from '@/hooks/use-stored';
import { afterDrive, type Trip, type TripTarget } from '@/hooks/use-trip';
import { espace, police, rayon, REPORT_META, texte, type Couleurs } from '@/theme';
import { autreRoute, difference, type Choix } from '@/utils/apercu';
import { stationName } from '@/utils/charge';
import { areaCharge, areaFuel, areaName, areaServices } from '@/utils/areas';
import { linesLabel, stopName } from '@/utils/transit';
import { formatCents, formatStay } from '@/utils/format';
import { formatDistance, walkingMinutes } from '@/utils/geo';
import { along, cumulative, formatClock, formatDuration, type Area, type Route } from '@/utils/route';
import { CLE_DUREE, DUREES_SUR_PLACE, prixSurPlace } from '@/utils/stationnement';
import { forVehicle, sameTarget, targetPoint, tooLow } from '@/utils/targets';
import { CLE_PROFIL, formatMetres, type ProfilVehicule } from '@/utils/vehicules';
import { FUELS, fuelLabel, HOME_KWH, LITRE_STEPS, routeCost, tripCost, type ChargeAt, type Combustion } from '@/utils/cost';
import { arrivalPercent, LOW_PERCENT, type EvModel } from '@/utils/ev';
import { CRITAIR, critairLabel, paris, refused, ruleActive, zoneAt, zoneCrossed, type Critair, type Zone } from '@/utils/zfe';
import { formatHoraires } from '@/utils/horaires';

import { driveTo } from './car-sheet';
import { EtapesFeuille } from './etapes-feuille';
import { ICON } from './report-icons';

const ios = Platform.OS === 'ios';

/** Signalements qui comptent pour choisir un itinéraire. */
const BLOCKING = new Set<Report['kind']>(['accident', 'bouchon', 'travaux', 'obstacle', 'route_fermee', 'voie', 'objet', 'vehicule', 'inondation']);

type Props = {
  trip: Trip;
  reports: Report[];
  c: Couleurs;
  bottomInset: number;
  onSelect: (i: number) => void;
  onGo: (i: number) => void;
  avoid: readonly Avoid[];
  vehicle: Vehicle;
  /** Zones à faibles émissions autour de la destination. */
  zones: readonly Zone[];
  onChange: (change: { target?: TripTarget; depart?: number | null; avoid?: Avoid[]; vehicle?: Vehicle }) => void;
  /** « Prévoir un trajet » : conduite et marche du trajet affiché (s), et où l'on s'arrête. */
  onPrevoir: (dureeS: number, arret: string) => void;
  /** Au départ choisi, ou tout près : on peut partir. Sinon le trajet se prépare. */
  surPlace: boolean;
  /** Hauteur prise en haut par la barre d'état. */
  haut: number;
  /** Les étapes couvrent la carte : ce qui est posé dessus n'a plus de place. */
  onPlein: (plein: boolean) => void;
};

/** Glissé au-delà (pt), la poignée ouvre ou ferme les options. */
const DRAG = 40;

/** Départs proposés, en minutes à partir de maintenant (0 : maintenant). */
const DEPARTS = [0, 15, 30, 60, 120];

/**
 * Aperçu du trajet (maquettes premium.html V5 et depart.html) : deux routes au plus, l'heure de départ,
 * le coût, une place où se garer, et « Partir ». D'un autre endroit que le sien, on prépare le trajet et
 * on lit ses étapes. Tout ce qui se règle est dans les options ; une alerte ne s'affiche que si elle
 * change la décision.
 */
export function TripPanel({ trip, reports, c, bottomInset, onSelect, onGo, avoid, vehicle, zones, onChange, onPrevoir, surPlace, haut, onPlein }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const [etapes, setEtapes] = useState(false);
  useEffect(() => {
    onPlein(etapes);
    return () => onPlein(false);
  }, [etapes, onPlein]);
  const [choosing, setChoosing] = useState(false);
  const { height } = useWindowDimensions();
  // Les arrêts qui valent pour ce véhicule (arceaux à vélo, places motos d'abord à moto).
  const options = forVehicle(trip.options, vehicle);
  const now = useNow();
  // Heure de départ : choisie, ou maintenant.
  const start = trip.depart ?? now;
  const car = vehicle === 'car';
  const target = trip.target;

  // Coût du trajet (voiture) : carburant de la fiche voiture, ou électricité pour une électrique.
  const [ev] = useStored<EvModel | null>('zelo.ve', null);
  const [combustion, setCombustion] = useStored<Combustion | null>('zelo.carburant', null);
  const [chargeAt, setChargeAt] = useStored<ChargeAt>('zelo.recharge', 'base');
  const [battery, setBattery] = useStored('zelo.batterie', 80);
  const [people, setPeople] = useState(1);
  // Hauteur de « Mon véhicule » : un parking trop bas se voit dans la liste, mais ne se choisit pas.
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const hauteur = car ? (profil?.hauteur ?? null) : null;
  // Durée sur place : le prix du parking pour ce temps-là, pas seulement pour 1 h.
  const [stay, setStay] = useStored<number>(CLE_DUREE, 120);
  const source: EnergySource | null = !car ? null : ev ? { kind: 'electric', at: chargeAt } : combustion ? { kind: 'fuel', fuel: combustion.fuel } : null;
  const origin = trip.routes[0]?.coordinates[0];
  const energy = useEnergyPrice(source, origin ? { lat: origin[1], lon: origin[0] } : null);
  const per100 = ev ? ev.kwhPer100km : combustion?.litresPer100;
  const costOf = car && energy && energy !== 'error' && per100 ? (meters: number) => tripCost(per100, energy.price, meters) : null;
  const costs = trip.routes.map((r) => (vehicle === 'bike' ? null : routeCost(costOf ? costOf(r.distance) : null, r.toll, people)));

  const route = trip.routes[trip.selected];
  const after = route ? afterDrive(trip, route, start) : 0;
  const total = (route?.duration ?? 0) + (after ?? 0);
  const eta = route && after !== null ? formatClock(new Date(start + total * 1000)) : null;
  const choix = trip.routes.map((r, i) => ({ duree: r.duration + (afterDrive(trip, r, start) ?? 0), metres: r.distance, cout: costs[i]?.total ?? null }));
  // La plus rapide, et celle qui est choisie ou qui vaut le plus la peine ; les autres restent sur la carte.
  const tuiles = [0, trip.selected || (autreRoute(choix, 0) ?? 1)].filter((i) => trip.routes[i]);
  // Se garer tout près : proposé en un appui, jamais imposé. Un arrêt déjà choisi reste affiché, coché.
  const parking = options.length < 2 ? undefined : target.kind !== 'dropoff' ? target : options.find((t) => t.kind === 'parking' && !tooLow(t, hauteur));
  const arrive = start + (route?.duration ?? 0) * 1000;
  // Batterie trop juste pour ce trajet : la recharge devient la décision à prendre.
  const reste = car && ev && route ? Math.round(arrivalPercent(ev, battery, route.distance)) : null;

  const share = () => {
    if (!route) return;
    void Share.share({ message: eta ? `Arrivée à ${eta}, ${trip.destination.name}.` : `En route vers ${trip.destination.name}.` });
  };

  const grip = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dy) < DRAG) return setOuvert((o) => !o);
          setOuvert(g.dy < 0);
        },
      }),
    [],
  );

  const pret = route && trip.horsZone == null && !trip.error;
  // Le relais (tram, bus) dépend des horaires : pas d'heure de départ à prévoir sans eux.
  const prevoir = target.kind === 'parkride' ? null : () => route && onPrevoir(route.duration + (trip.walk?.duration ?? 0), arretLabel(target));
  const departs = {
    actions: [
      ...DEPARTS.map((m) => ({ id: String(m), title: m === 0 ? 'Maintenant' : `Dans ${m < 60 ? `${m} min` : `${m / 60} h`}` })),
      ...(prevoir ? [{ id: 'prevoir', title: 'Prévoir ce trajet' }] : []),
    ],
    choisir: (id: string) => (id === 'prevoir' ? prevoir?.() : onChange({ depart: id === '0' ? null : Date.now() + Number(id) * 60_000 })),
  };
  const depart = trip.depart === null ? 'Départ maintenant' : `Départ à ${formatClock(new Date(trip.depart))}`;
  const cout = costs[trip.selected];

  if (etapes && route)
    return (
      <Animated.View entering={FadeIn.duration(160)} style={[ios ? styles.cardIos : styles.cardAndroid, styles.etapes, { backgroundColor: c.fond.surface, paddingBottom: bottomInset }]}>
        <Retour onRetour={() => setEtapes(false)} />
        <EtapesFeuille
          c={c}
          route={route}
          depart={trip.origine?.name ?? 'Ma position'}
          arrivee={trip.destination.name}
          hauteur={height - haut - espace[3] - espace[4] - bottomInset}
          onFermer={() => setEtapes(false)}
        />
      </Animated.View>
    );

  return (
    <Animated.View
      layout={LinearTransition.duration(220)}
      style={[
        ios ? styles.cardIos : styles.cardAndroid,
        { backgroundColor: c.fond.surface, paddingBottom: espace[4] + (ios ? 0 : bottomInset), maxHeight: Math.round(height * 0.8) },
        ios && { marginBottom: Math.max(espace[2], bottomInset - espace[3]) },
      ]}
    >
      <View
        {...grip.panHandlers}
        hitSlop={{ top: 8, bottom: 8 }}
        style={styles.grip}
        accessible
        accessibilityRole="button"
        accessibilityLabel={ouvert ? 'Fermer les options' : 'Ouvrir les options'}
        onAccessibilityTap={() => setOuvert((o) => !o)}
      >
        <View style={[styles.handle, { backgroundColor: c.texte.tertiaire }]} />
      </View>
      {ouvert && (
        <View style={styles.header}>
          <Text numberOfLines={1} style={[texte.titre, styles.title, { color: c.texte.principal }]} accessibilityRole="header">
            {choosing ? 'Stationnement' : 'Options du trajet'}
          </Text>
          <Pressable onPress={() => (choosing ? setChoosing(false) : setOuvert(false))} accessibilityRole="button" style={styles.ok}>
            <Text style={[texte.corpsFort, { color: c.action }]}>{choosing ? 'Retour' : 'OK'}</Text>
          </Pressable>
        </View>
      )}

      {choosing && ouvert ? (
        <Animated.ScrollView entering={FadeIn.duration(160)} style={styles.body} bounces={false}>
          {options.map((t) => {
            const on = sameTarget(t, target);
            const bas = tooLow(t, hauteur);
            return (
              <Pressable
                key={t.kind === 'dropoff' ? 'dropoff' : `${t.kind}-${t.item.id}`}
                onPress={() => {
                  setChoosing(false);
                  if (!on) onChange({ target: t });
                }}
                disabled={bas}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: bas }}
                style={({ pressed }) => [styles.option, (on || pressed) && { backgroundColor: c.fond.attenue }, bas && { opacity: 0.6 }]}
              >
                <TargetIcon t={t} c={c} size={20} />
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={[texte.corps, { color: c.texte.principal }]}>
                    {title(t)}
                  </Text>
                  <Text numberOfLines={1} style={[texte.secondaire, { color: bas ? c.alerte.base : c.texte.secondaire }]}>
                    {bas && t.kind !== 'dropoff' && t.kind !== 'charge' ? `Trop bas, ${formatMetres(t.item.maxHeight!)}` : detail(t, stay)}
                  </Text>
                </View>
                {on && <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={c.texte.principal} size={18} />}
              </Pressable>
            );
          })}
        </Animated.ScrollView>
      ) : ouvert ? (
        <Animated.ScrollView entering={FadeIn.duration(160)} style={styles.body} bounces={false}>
          <Reglage
            c={c}
            nom="Départ"
            valeur={trip.depart === null ? 'Maintenant' : formatClock(new Date(trip.depart))}
            actions={departs.actions}
            onChoose={departs.choisir}
          />
          <Reglage
            c={c}
            nom="Véhicule"
            valeur={VEHICLES.find(([id]) => id === vehicle)![1]}
            actions={VEHICLES.map(([id, t]) => ({ id, title: t, on: id === vehicle }))}
            onChoose={(id) => id !== vehicle && onChange({ vehicle: id as Vehicle })}
          />
          {vehicle !== 'bike' && (
            <Reglage
              c={c}
              nom="Éviter"
              valeur={avoid.length === 0 ? 'Rien' : AVOID.filter(([id]) => avoid.includes(id)).map(([, t]) => t).join(', ')}
              actions={AVOID.map(([id, t]) => ({ id, title: t, on: avoid.includes(id) }))}
              onChoose={(id) => {
                const a = id as Avoid;
                onChange({ avoid: avoid.includes(a) ? avoid.filter((x) => x !== a) : [...avoid, a] });
              }}
            />
          )}
          {options.length > 1 && <Ligne c={c} nom="Stationnement" valeur={target.kind === 'dropoff' ? 'À la destination' : short(target)} onPress={() => setChoosing(true)} />}
          {car && target.kind === 'parking' && target.item.tariff && (
            <Reglage
              c={c}
              nom="Durée sur place"
              valeur={formatStay(stay)}
              actions={DUREES_SUR_PLACE.map((m) => ({ id: String(m), title: formatStay(m), on: m === stay }))}
              onChoose={(id) => setStay(Number(id))}
            />
          )}
          {car && ev && (
            <>
              <Reglage
                c={c}
                nom="Batterie au départ"
                valeur={`${battery} %`}
                actions={BATTERY_STEPS.map((p) => ({ id: String(p), title: `${p} %`, on: p === battery }))}
                onChoose={(id) => setBattery(Number(id))}
              />
              <Reglage
                c={c}
                nom="Recharge"
                valeur={chargeAt === 'borne' ? 'Sur borne' : chargeAt === 'creuses' ? 'Domicile, heures creuses' : 'Domicile'}
                actions={CHARGE_AT.map(([id, t]) => ({ id, title: t, on: id === chargeAt }))}
                onChoose={(id) => setChargeAt(id as ChargeAt)}
              />
            </>
          )}
          {car && !ev && (
            <Reglage
              c={c}
              nom="Carburant"
              valeur={combustion ? fuelLabel(combustion.fuel) : 'À choisir'}
              actions={FUELS.map((f) => ({ id: f.fuel, title: f.label, on: f.fuel === combustion?.fuel }))}
              onChoose={(id) => {
                const f = FUELS.find((x) => x.fuel === id)!;
                setCombustion({ fuel: f.fuel, litresPer100: combustion?.litresPer100 ?? f.litresPer100 });
              }}
            />
          )}
          {car && !ev && combustion && (
            <Reglage
              c={c}
              nom="Consommation"
              valeur={litres(combustion.litresPer100)}
              actions={LITRE_STEPS.map((l) => ({ id: String(l), title: litres(l), on: l === combustion.litresPer100 }))}
              onChoose={(id) => setCombustion({ ...combustion, litresPer100: Number(id) })}
            />
          )}
          {car && (
            <Reglage
              c={c}
              nom="Passagers"
              valeur={people === 1 ? 'Seul' : `${people} personnes`}
              actions={PEOPLE.map((n) => ({ id: String(n), title: n === 1 ? 'Seul' : `${n} personnes`, on: n === people }))}
              onChoose={(id) => setPeople(Number(id))}
            />
          )}
          {surPlace && <Ligne c={c} nom="Partager l’heure d’arrivée" onPress={share} />}
          {source && (
            <Text style={[texte.secondaire, styles.prix, { color: c.texte.secondaire }]}>
              {energy === undefined
                ? 'Prix en cours…'
                : energy === 'error'
                  ? 'Prix indisponible. Connexion requise.'
                  : energy === null
                    ? 'Aucun prix publié à proximité'
                    : `Calculé à ${unitPrice.format(energy.price)} €/${ev ? 'kWh' : 'L'}, ${energy.where}`}
            </Text>
          )}
          <Areas areas={route?.areas} c={c} />
        </Animated.ScrollView>
      ) : trip.horsZone != null ? (
        // Maquette etats.html : le dire, et passer la main à l'app de cartes du téléphone.
        <View style={styles.horsZone}>
          <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{`Guidage indisponible vers ${trip.destination.name}`}</Text>
          <Text style={[texte.corps, { color: c.texte.secondaire }]}>
            {`${trip.horsZone ? `Zone couverte : ${trip.horsZone}. ` : ''}Ce trajet peut s’ouvrir dans l’application de cartes du téléphone.`}
          </Text>
          <Pressable
            onPress={() => driveTo(trip.destination)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cartes, { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={[texte.corpsFort, { color: c.texte.inverse }]}>{Platform.OS === 'ios' ? 'Ouvrir dans Plans' : 'Ouvrir dans Maps'}</Text>
          </Pressable>
        </View>
      ) : trip.error ? (
        <Text style={[texte.corps, styles.message, { color: c.alerte.base }]}>{trip.error}</Text>
      ) : !route ? (
        <ActivityIndicator style={styles.message} color={c.texte.tertiaire} />
      ) : (
        <Animated.View entering={FadeIn.duration(160)} style={trip.loading && { opacity: 0.5 }}>
          {tuiles.length > 1 ? (
            <View style={styles.tuiles}>
              {tuiles.map((i) => (
                <Tuile key={i} c={c} choix={choix[i]!} choisie={i === trip.selected} ecart={difference(choix[trip.selected]!, choix[i]!)} onPress={() => onSelect(i)} />
              ))}
            </View>
          ) : (
            <View style={styles.seule}>
              <Text style={[styles.duration, { color: c.texte.principal }]}>{formatDuration(total)}</Text>
              <Text style={[texte.corps, { color: c.texte.secondaire }]}>{formatDistance(route.distance)}</Text>
            </View>
          )}
          <MenuView title="Départ" actions={departs.actions} onPressAction={(e) => departs.choisir(e.nativeEvent.event)}>
            <View accessible accessibilityRole="button" style={styles.rang}>
              <View style={styles.flex}>
                <Text style={[styles.nom, { color: c.texte.principal }]}>{depart}</Text>
                <Text style={[texte.secondaire, { color: eta ? c.texte.secondaire : c.alerte.base }]}>
                  {/* Temps de Valhalla sans trafic : l'écran le dit, une heure approchée n'est pas une promesse. */}
                  {eta ? `Arrivée à ${eta}${vehicle === 'bike' ? '' : ', sans compter les bouchons'}` : 'Plus de tram ni de bus à l’arrivée au relais'}
                </Text>
                {after ? (
                  <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>
                    {`${formatDuration(route.duration)} de route, puis ${formatDuration(after)} ${target.kind === 'parkride' ? 'en transport et à pied' : 'à pied'}`}
                  </Text>
                ) : null}
              </View>
              <SymbolView name={{ ios: 'chevron.down', android: 'expand_more' }} tintColor={c.texte.secondaire} size={24} />
            </View>
          </MenuView>
          {cout && (
            <View style={[styles.rang, { borderTopWidth: 1, borderTopColor: c.fond.separateur }]} accessible>
              <View style={styles.flex}>
                <Text style={[styles.nom, { color: c.texte.principal }]}>{cout.nom}</Text>
                {cout.detail ? <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>{cout.detail}</Text> : null}
              </View>
              <Text style={[styles.nom, styles.fort, { color: c.texte.principal }]}>{cout.valeur}</Text>
            </View>
          )}
          <Gene route={route} reports={reports} c={c} />
          {reste !== null && reste < LOW_PERCENT && (
            <Text style={[texte.corpsFort, styles.alerte, { color: c.alerte.base }]}>
              {reste <= 0 ? 'Batterie insuffisante pour arriver' : `Environ ${reste} % de batterie à l’arrivée`}
            </Text>
          )}
          <VigilanceNotice trip={trip} arrive={arrive} c={c} />
          <ZfeNotice zones={zones} trip={trip} vehicle={vehicle} options={options} arrive={arrive} c={c} onPark={(t) => onChange({ target: t })} />

          {parking && (
            <Proposition
              c={c}
              icon={<TargetIcon t={parking} c={c} size={22} />}
              titre={parking.kind === 'parking' ? parkingName(parking.item) : short(parking)}
              texteDetail={[detail(parking, stay), passe(parking, hauteur)].filter(Boolean).join(', ')}
              coche={target.kind !== 'dropoff'}
              onPress={() => onChange({ target: target.kind === 'dropoff' ? parking : { kind: 'dropoff' } })}
            />
          )}
        </Animated.View>
      )}

      {!ouvert && (pret || trip.error) && (
        <View style={styles.actions}>
          {pret && (surPlace || prevoir) && (
            <Pressable
              onPress={() => (surPlace ? onGo(trip.selected) : prevoir?.())}
              disabled={trip.loading}
              accessibilityRole="button"
              accessibilityLabel={surPlace ? `Partir, ${formatDuration(total)}` : undefined}
              style={({ pressed }) => [styles.partir, { backgroundColor: c.action, opacity: pressed || trip.loading ? 0.7 : 1 }]}
            >
              <Text style={[styles.gros, { color: c.surAction }]}>{surPlace ? 'Partir' : 'Prévoir ce trajet'}</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => (surPlace || !pret ? setOuvert(true) : setEtapes(true))}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondaire, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[styles.gros, { color: c.texte.principal }]}>{surPlace || !pret ? 'Options' : 'Étapes'}</Text>
          </Pressable>
        </View>
      )}
      {!ouvert && pret && !surPlace && (
        <Text style={[texte.secondaire, styles.note, { color: c.texte.secondaire }]}>Guidage disponible une fois au point de départ</Text>
      )}
    </Animated.View>
  );
}

/** « hauteur compatible (1,80 m) » : seulement quand les deux hauteurs sont connues. */
const passe = (t: TripTarget, hauteur: number | null) =>
  (t.kind === 'parking' || t.kind === 'parkride') && hauteur !== null && t.item.maxHeight != null && !tooLow(t, hauteur)
    ? `hauteur compatible (${formatMetres(t.item.maxHeight)})`
    : null;

/** Android : « retour » referme les étapes avant l'aperçu. */
function Retour({ onRetour }: { onRetour: () => void }) {
  const retour = useEffectEvent(onRetour);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      retour();
      return true;
    });
    return () => sub.remove();
  }, []);
  return null;
}

/** Une route : sa durée et sa longueur. Choisie, elle prend le contour bleu. */
function Tuile({ c, choix, choisie, ecart, onPress }: { c: Couleurs; choix: Choix; choisie: boolean; /** Lu à voix haute : « 1 min de plus, 5 km de moins ». */ ecart: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: choisie }}
      accessibilityLabel={[formatDuration(choix.duree), formatDistance(choix.metres), ecart].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.tuile, { backgroundColor: choisie ? c.choisi : c.fond.attenue, borderColor: choisie ? c.action : 'transparent', opacity: pressed ? 0.7 : 1 }]}
    >
      <Text numberOfLines={1} style={[styles.tuileDuree, { color: c.texte.principal }]}>{formatDuration(choix.duree)}</Text>
      <Text numberOfLines={1} style={[texte.secondaire, { color: c.texte.secondaire }]}>{formatDistance(choix.metres)}</Text>
    </Pressable>
  );
}

/** Un parking où s'arrêter, coché une fois pris. */
function Proposition(props: { c: Couleurs; icon: ReactNode; titre: string; texteDetail: string; coche: boolean; onPress: () => void }) {
  const { c, icon, titre, texteDetail, coche, onPress } = props;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: coche }}
      style={({ pressed }) => [styles.proposition, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
    >
      {icon}
      <View style={styles.flex}>
        <Text numberOfLines={1} style={[texte.corpsFort, { color: c.texte.principal }]}>{titre}</Text>
        <Text numberOfLines={2} style={[texte.secondaire, styles.chiffres, { color: c.texte.secondaire }]}>{texteDetail}</Text>
      </View>
      <SymbolView
        name={coche ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'plus.circle', android: 'add_circle' }}
        tintColor={coche ? c.action : c.texte.secondaire}
        size={22}
      />
    </Pressable>
  );
}

/** Ligne des options : un nom, une valeur. */
function Ligne({ c, nom, valeur, onPress }: { c: Couleurs; nom: string; valeur?: string; onPress?: () => void }) {
  const contenu = (
    <>
      <Text style={[texte.corps, { color: c.texte.principal }]}>{nom}</Text>
      {valeur && <Text numberOfLines={1} style={[texte.corps, styles.valeur, { color: c.texte.secondaire }]}>{valeur}</Text>}
    </>
  );
  const style = [styles.ligne, { borderTopColor: c.fond.separateur }];
  // Dans un menu, c'est lui qui prend l'appui.
  if (!onPress) return <View style={style} accessible accessibilityRole="button" accessibilityLabel={[nom, valeur].filter(Boolean).join(', ')}>{contenu}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" style={style}>{contenu}</Pressable>;
}

function Reglage(props: { c: Couleurs; nom: string; valeur: string; actions: { id: string; title: string; on?: boolean }[]; onChoose: (id: string) => void }) {
  const { c, nom, valeur, actions, onChoose } = props;
  return (
    <MenuView
      title={nom}
      actions={actions.map(({ id, title: t, on }) => ({ id, title: t, state: on === undefined ? undefined : on ? 'on' : 'off' }))}
      onPressAction={(e) => onChoose(e.nativeEvent.event)}
    >
      <Ligne c={c} nom={nom} valeur={valeur} />
    </MenuView>
  );
}

/** Le premier signalement gênant rencontré sur ce trajet. */
function Gene({ route, reports, c }: { route: Route; reports: Report[]; c: Couleurs }) {
  const hit = useMemo(() => {
    const cum = cumulative(route.coordinates);
    return along(route, cum, reports.filter((r) => BLOCKING.has(r.kind))).sort((a, b) => a.along - b.along)[0];
  }, [route, reports]);
  if (!hit) return null;
  return (
    <View style={styles.report}>
      <Image source={ICON[hit.item.kind]} style={styles.geneIcon} />
      <Text numberOfLines={1} style={[texte.corpsFort, styles.flex, { color: c.texte.principal }]}>
        {REPORT_META[hit.item.kind].label + (hit.street ? `, ${hit.street}` : '')}
      </Text>
    </View>
  );
}

const BATTERY_STEPS = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10];

const PEOPLE = [1, 2, 3, 4, 5];
const CHARGE_AT: [ChargeAt, string][] = [
  ['base', `Domicile, ${HOME_KWH.base.toFixed(2).replace('.', ',')} €/kWh`],
  ['creuses', `Domicile, heures creuses, ${HOME_KWH.creuses.toFixed(2).replace('.', ',')} €/kWh`],
  ['borne', 'Sur borne, prix moyen à proximité'],
];
const litres = (l: number) => `${String(l).replace('.', ',')} L/100 km`;
const unitPrice = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

/** Vigilance orange ou rouge de Météo-France à l'arrivée. La pluie et la vigilance jaune ne changent pas la décision. */
function VigilanceNotice({ trip, arrive, c }: { trip: Trip; arrive: number; c: Couleurs }) {
  const stop = targetPoint(trip.target, trip.destination);
  // Une demande par quart d'heure d'arrivée et par arrêt, pas à chaque seconde du compte à rebours.
  const slot = Math.round(arrive / 900_000);
  const [vigilance, setVigilance] = useState<Vigilance | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    getWeather(stop, slot * 900_000, ctl.signal).then(
      (w) => setVigilance(w.vigilance),
      () => setVigilance(null),
    );
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop.lat, stop.lon, slot]);
  if (!vigilance || vigilance.color === 'jaune') return null;
  return (
    <View style={styles.report} accessible accessibilityLabel={`Vigilance ${vigilance.color} Météo-France, ${vigilance.phenomena.join(', ')}`}>
      <View style={[styles.dot, { backgroundColor: VIGILANCE_COLOR[vigilance.color] }]} />
      <Text style={[texte.corpsFort, styles.flex, { color: c.texte.principal }]}>{`Vigilance ${vigilance.color}, ${vigilance.phenomena.join(', ')}`}</Text>
    </View>
  );
}

/** Couleurs officielles de la carte de vigilance. */
const VIGILANCE_COLOR = { orange: '#FF8C00', rouge: '#E4002B' } as const;

/**
 * ZFE : là où la voiture s'arrête (parking, borne, relais, ou la destination pour une dépose),
 * ou le trajet qui y mène, est-il interdit à sa vignette à l'heure d'arrivée ? On la demande une
 * fois (elle reste sur le téléphone), puis on propose de se garer hors zone. Jour et heures en
 * heure de Paris, pas celle du téléphone.
 */
function ZfeNotice(props: {
  zones: readonly Zone[];
  trip: Trip;
  vehicle: Vehicle;
  options: TripTarget[];
  /** Heure d'arrivée (ms). */
  arrive: number;
  c: Couleurs;
  onPark: (t: TripTarget) => void;
}) {
  const { zones, trip, vehicle, options, arrive, c, onPark } = props;
  const day = paris(arrive).day;
  const [vignette, setVignette] = useStored<Critair | null>('zelo.critair', null);
  const [editing, setEditing] = useState(false);
  if (vehicle === 'bike') return null;
  const stopZone = zoneAt(zones, targetPoint(trip.target, trip.destination), day);
  // Arrêt hors zone, mais le trajet la traverse : la circulation y est interdite aussi.
  const zone = stopZone ?? zoneCrossed(zones, trip.routes[trip.selected]?.coordinates ?? [], day);
  const rule = zone?.[vehicle === 'moto' ? 'moto' : 'car'];
  if (!zone || !rule) return null;

  if (!vignette || editing)
    return (
      <View style={styles.notice}>
        <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>
          {`${stopZone ? 'L’arrêt se trouve dans' : 'Le trajet traverse'} la ${zone.name}. Vignette Crit’Air du véhicule :`}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {CRITAIR.map((v) => (
            <Pressable
              key={v}
              onPress={() => {
                setVignette(v);
                setEditing(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: v === vignette }}
              style={[styles.chip, { borderColor: v === vignette ? c.action : c.fond.separateur }]}
            >
              <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{v === 'EL' ? 'Électrique' : v === 'NC' ? 'Sans' : v.slice(1)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );

  if (!refused(vignette, rule)) return null;
  // Horaires écrits en français ; format inconnu : rien plutôt que le texte brut d'OSM (#364).
  const ecrit = rule.hours && rule.hours !== '24/7' ? formatHoraires(rule.hours) : null;
  const hours = ecrit ? ` (${ecrit.charAt(0).toLowerCase()}${ecrit.slice(1)})` : '';
  // Horaires compris et hors plage à l'arrivée : on le dit sans alerter. Format inconnu (null) :
  // la règle est tenue pour permanente, horaires affichés.
  if (ruleActive(rule.hours, arrive) === false)
    return (
      <View style={styles.notice}>
        <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>
          {`${critairLabel(vignette)} : interdite dans la ${zone.name}${hours}, autorisée à l’heure d’arrivée.`}
        </Text>
      </View>
    );
  const inZone = (t: TripTarget) => zoneAt([zone], targetPoint(t, trip.destination), day) !== undefined;
  // Hors zone : le parking relais d'abord (on finit en tram ou en bus), puis le plus proche.
  // Si seul le trajet traverse la zone, changer d'arrêt n'y change rien : pas de proposition.
  const outside = stopZone
    ? [...options.filter((t) => t.kind === 'parkride'), ...options].find((t) => t.kind !== 'dropoff' && !inZone(t))
    : undefined;
  return (
    <View style={[styles.notice, { backgroundColor: c.fond.attenue }]}>
      <Text style={[texte.corps, { color: c.alerte.base }]}>
        {stopZone
          ? `${critairLabel(vignette)} : interdite dans la ${zone.name}${hours}.`
          : `${critairLabel(vignette)} : ce trajet traverse la ${zone.name}, interdite${hours}.`}
      </Text>
      <View style={styles.noticeRow}>
        {outside && (
          <Pressable onPress={() => onPark(outside)} accessibilityRole="button" style={[styles.chip, { borderColor: c.action }]}>
            <Text numberOfLines={1} style={[texte.corpsFort, styles.chipText, { color: c.action }]}>{`Stationner hors zone : ${short(outside)}`}</Text>
          </Pressable>
        )}
        {zone.url && (
          <Pressable onPress={() => void Linking.openURL(zone.url!)} accessibilityRole="link" hitSlop={8}>
            <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>Dérogations</Text>
          </Pressable>
        )}
        <Pressable onPress={() => setEditing(true)} accessibilityRole="button" hitSlop={8}>
          <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>Changer de vignette</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Aires du trajet choisi : où s'arrêter, ce qu'on y trouve, le prix du plein et les bornes libres. */
function Areas({ areas, c }: { areas: Area[] | undefined; c: Couleurs }) {
  if (!areas?.length) return null;
  return (
    <View style={[styles.areas, { borderTopColor: c.fond.separateur }]}>
      <Text style={[texte.petit, styles.caption, { color: c.texte.secondaire }]}>Aires sur le trajet</Text>
      {areas.map((a) => {
        const facts = [formatDistance(a.along), areaFuel(a), areaCharge(a)].filter(Boolean).join(', ');
        return (
          <View key={a.id} style={styles.area} accessible accessibilityLabel={`${areaName(a)}, ${facts}. ${areaServices(a)}`}>
            <Text numberOfLines={1} style={[texte.corpsFort, { color: c.texte.principal }]}>
              {areaName(a)}
            </Text>
            <Text numberOfLines={2} style={[texte.secondaire, { color: c.texte.secondaire, fontVariant: ['tabular-nums'] }]}>
              {facts}
            </Text>
            {a.services.length > 0 && (
              <Text numberOfLines={2} style={[texte.secondaire, { color: c.texte.secondaire }]}>
                {areaServices(a)}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const VEHICLES: [Vehicle, string][] = [
  ['car', 'Voiture'],
  ['moto', 'Moto'],
  ['bike', 'Vélo'],
];

const AVOID: [Avoid, string][] = [
  ['tolls', 'Péages'],
  ['highways', 'Autoroutes'],
];

function TargetIcon({ t, c, size }: { t: TripTarget; c: Couleurs; size: number }) {
  if (t.kind === 'parkride') {
    const first = t.relay.journeys[0]?.legs.find((l) => l.line)?.line;
    const icon = first?.mode === 'bus' ? ({ ios: 'bus.fill', android: 'directions_bus' } as const) : ({ ios: 'tram.fill', android: 'tram' } as const);
    return <SymbolView name={icon} tintColor={first ? `#${first.color}` : c.texte.secondaire} size={size} />;
  }
  if (t.kind === 'parking' && t.item.vehicle === 'bike') return <SymbolView name={{ ios: 'bicycle', android: 'pedal_bike' }} tintColor={c.stationnement.base} size={size} />;
  if (t.kind === 'parking' && t.item.vehicle === 'moto') return <SymbolView name={{ ios: 'motorcycle', android: 'two_wheeler' }} tintColor={c.stationnement.base} size={size} />;
  if (t.kind === 'parking') return <Text style={{ color: c.stationnement.base, fontFamily: police, fontSize: size, fontWeight: '700' }}>P</Text>;
  if (t.kind === 'charge') return <SymbolView name={{ ios: 'bolt.fill', android: 'bolt' }} tintColor={c.recharge.base} size={size} />;
  return <SymbolView name={{ ios: 'car.fill', android: 'directions_car' }} tintColor={c.texte.secondaire} size={size} />;
}

/** Nom d'un parking, ou de ce qu'il est quand OSM ne le nomme pas (arceaux, places motos). */
const parkingName = (p: Parking) => p.name || (p.vehicle === 'bike' ? 'Arceaux vélo' : p.vehicle === 'moto' ? 'Places motos' : 'Parking');

const short = (t: TripTarget) =>
  t.kind === 'dropoff'
    ? 'Dépose'
    : t.kind === 'parkride'
      ? 'Parking relais et transports'
      : t.kind === 'parking'
        ? parkingName(t.item)
        : stationName(t.item.name, t.item.operator);

const title = (t: TripTarget) =>
  t.kind === 'dropoff'
    ? 'Dépose à l’entrée'
    : t.kind === 'parking'
      ? parkingName(t.item)
      : t.kind === 'parkride'
        ? `${t.item.name || 'Parking relais'} et ${t.relay.journeys[0] ? linesLabel(t.relay.journeys[0]).toLowerCase() : 'transports'}`
        : `${stationName(t.item.name, t.item.operator)}, ${Math.round(t.item.maxPowerKw)} kW`;

/** « Parking d'Erlon, puis 4 min à pied » ; « Dépose à l'entrée ». */
const arretLabel = (t: TripTarget) =>
  t.kind === 'dropoff' ? 'Dépose à l’entrée' : `${short(t)}, puis ${walkingMinutes(t.walk)} min à pied`;

function detail(t: TripTarget, stay: number) {
  if (t.kind === 'dropoff') return 'Pas de stationnement';
  const walk = `${walkingMinutes(t.walk)} min à pied`;
  if (t.kind === 'parkride') {
    const j = t.relay.journeys[0];
    return j ? `${linesLabel(j)} jusqu’à ${stopName(j.legs.at(-1)!.to.name)}, puis ${walk}` : walk;
  }
  if (t.kind === 'charge') {
    // Comme sur la carte : sans état publié depuis 1 h, on ne compte pas les points libres.
    const { available: n, observedAt } = t.item;
    const frais = n !== null && observedAt !== null && Date.now() - Date.parse(observedAt) <= 60 * 60_000;
    return frais ? `${n} libre${n > 1 ? 's' : ''}, ${walk}` : walk;
  }
  if (t.kind === 'parking' && t.item.vehicle !== 'car') {
    const places = t.item.capacity ? `${t.item.capacity} places` : null;
    return [places, t.item.covered ? 'Abrité' : null, walk].filter(Boolean).join(', ');
  }
  const price = prixSurPlace(t.item.tariff, stay);
  if (price !== null) return `${formatStay(stay)} : ${formatCents(price)}, ${walk}`;
  const first = t.item.tariff?.prices[0];
  if (first) return `${formatStay(first.minutes)} : ${formatCents(first.cents)}, ${walk}`;
  return t.item.fee === false ? `Gratuit, ${walk}` : walk;
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 20, shadowOffset: { width: 0, height: -2 }, elevation: 8 };

const styles = StyleSheet.create({
  notice: { marginHorizontal: espace[4], marginBottom: espace[2], padding: espace[3], borderRadius: rayon.s, gap: espace[2] },
  noticeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espace[3] },
  cardIos: { marginHorizontal: espace[2], borderRadius: 34, paddingHorizontal: espace[5], ...shadow },
  cardAndroid: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: espace[5], ...shadow },
  grip: { height: 28, alignItems: 'center', paddingTop: 9 },
  handle: { width: 36, height: 4, borderRadius: 2, opacity: 0.45 },
  etapes: { paddingTop: espace[4] },
  tuiles: { flexDirection: 'row', gap: espace[2] + 2, marginBottom: espace[1] + 2 },
  tuile: { flex: 1, borderRadius: 18, borderWidth: 2, paddingHorizontal: espace[3], paddingVertical: espace[2] + 2 },
  tuileDuree: { fontFamily: police, fontSize: 27, lineHeight: 32, fontWeight: '600', letterSpacing: -0.6 },
  seule: { flexDirection: 'row', alignItems: 'baseline', gap: espace[2] + 2 },
  rang: { minHeight: 58, paddingVertical: espace[2], flexDirection: 'row', alignItems: 'center', gap: espace[3] },
  nom: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '500' },
  fort: { fontWeight: '600' },
  note: { textAlign: 'center', marginTop: espace[3] },
  body: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: espace[2] },
  title: { flex: 1 },
  chipsRow: { gap: espace[2], paddingHorizontal: espace[4] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace[2],
    minHeight: 44,
    paddingHorizontal: espace[3],
    borderRadius: rayon.s,
    borderWidth: 1,
  },
  chipText: { maxWidth: 200 },
  caption: { marginBottom: espace[1] },
  option: { flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingHorizontal: espace[3], paddingVertical: espace[2], borderRadius: rayon.s },
  message: { paddingVertical: espace[5] },
  areas: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: espace[3], marginTop: espace[1] },
  area: { paddingVertical: espace[2], gap: 2 },
  flex: { flex: 1 },
  duration: { fontFamily: police, fontSize: 42, lineHeight: 46, fontWeight: '600', letterSpacing: -1.2 },
  report: { flexDirection: 'row', alignItems: 'center', gap: espace[2], marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  geneIcon: { width: 28, height: 28 },
  chiffres: { fontVariant: ['tabular-nums'] },
  alerte: { marginTop: espace[2] },
  ok: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  proposition: { flexDirection: 'row', alignItems: 'center', gap: espace[3], minHeight: 56, marginTop: espace[4], paddingHorizontal: espace[4], paddingVertical: espace[2], borderRadius: rayon.m },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espace[4], minHeight: 56, borderTopWidth: StyleSheet.hairlineWidth },
  valeur: { flexShrink: 1, textAlign: 'right' },
  prix: { paddingVertical: espace[3], fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: espace[2], marginTop: espace[4] },
  partir: { flex: 1, height: 58, borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
  gros: { fontFamily: police, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  secondaire: { height: 58, paddingHorizontal: espace[6], borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
  horsZone: { gap: espace[2], paddingVertical: espace[4] },
  cartes: { minHeight: 52, marginTop: espace[2], borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
});

