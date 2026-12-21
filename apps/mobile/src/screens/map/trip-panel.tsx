import { MenuView } from '@expo/ui/community/menu';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, PanResponder, Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getWeather, type Avoid, type Outlook, type Parking, type Report, type Vehicle, type Vigilance } from '@/api/zelo';
import { useNow } from '@/hooks/use-now';
import { useEnergyPrice, type EnergyPrice, type EnergySource } from '@/hooks/use-energy-price';
import { useStored } from '@/hooks/use-stored';
import type { Trip, TripTarget } from '@/hooks/use-trip';
import { espace, police, rayon, REPORT_META, texte, type Couleurs } from '@/theme';
import { stationName } from '@/utils/charge';
import { areaCharge, areaFuel, areaName, areaServices } from '@/utils/areas';
import { linesLabel, relayDuration, stopName } from '@/utils/transit';
import { formatCents, formatStay } from '@/utils/format';
import { formatDistance, walkingMinutes } from '@/utils/geo';
import { along, cumulative, formatClock, formatDuration, type Area, type Route } from '@/utils/route';
import { CLE_DUREE, DUREES_SUR_PLACE, prixSurPlace } from '@/utils/stationnement';
import { forVehicle, sameTarget, sheltered, targetPoint, tooLow } from '@/utils/targets';
import { CLE_PROFIL, formatMetres, type ProfilVehicule } from '@/utils/vehicules';
import { cheapestRoute, FUELS, fuelLabel, HOME_KWH, LITRE_STEPS, routeCost, tripCost, type ChargeAt, type Combustion, type Fuel } from '@/utils/cost';
import { arrivalPercent, LOW_PERCENT, type EvModel } from '@/utils/ev';
import { CRITAIR, critairLabel, paris, refused, ruleActive, zoneAt, zoneCrossed, type Critair, type Zone } from '@/utils/zfe';

import { driveTo } from './car-sheet';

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
  onClose: () => void;
  /** « Prévoir un trajet » : conduite et marche du trajet affiché (s), et où l'on s'arrête. */
  onPrevoir: (dureeS: number, arret: string) => void;
  size: PanelSize;
  onSize: (s: PanelSize) => void;
};

/**
 * Hauteur du panneau (maquette aperçu V13). Réduit : le trajet choisi, son coût et « Y aller ».
 * Moyen : tout, sur 62 % de l'écran au plus. Plein : tout l'écran sous la barre d'état.
 */
export type PanelSize = 'reduit' | 'moyen' | 'plein';
const SIZES: PanelSize[] = ['reduit', 'moyen', 'plein'];
const SIZE_LABEL: Record<PanelSize, string> = { reduit: 'réduit', moyen: 'moyen', plein: 'plein écran' };
/** Glissé au-delà, la poignée passe au cran suivant. */
const DRAG = 40;
/** Lancer : au-delà de cette vitesse (pt/ms), un geste même court passe au cran suivant. */
const FLICK = 0.5;
/** Ressort des crans (maquette V14) : rapide, avec un léger rebond. */
const SPRING = { damping: 18, stiffness: 220, mass: 0.9 };
/** Au-delà des crans, la feuille résiste : elle ne suit plus le doigt qu'au tiers. */
const RESIST = 0.3;

/** Départs proposés, en minutes à partir de maintenant (0 : maintenant). */
const DEPARTS = [0, 15, 30, 60, 120];

/** Aperçu du trajet (maquettes 03 et 03b) : où se garer, puis les itinéraires et « Y aller ». */
export function TripPanel({ trip, reports, c, bottomInset, onSelect, onGo, avoid, vehicle, zones, onChange, onClose, onPrevoir, size, onSize }: Props) {
  const bike = vehicle === 'bike';
  // Les arrêts qui valent pour ce véhicule (arceaux à vélo, places motos d'abord à moto).
  const options = forVehicle(trip.options, vehicle);
  const [choosing, setChoosing] = useState(false);
  const now = useNow();
  // Heure de départ : choisie, ou maintenant.
  const start = trip.depart ?? now;
  const walkTime = trip.walk?.duration ?? 0;
  /**
   * Après la conduite : la marche, ou par le relais la marche au quai, l'attente, le tram et la
   * marche finale ; null s'il n'y a plus de départ à l'arrivée au relais (l'heure serait fausse).
   */
  const afterDrive = (r: Route) => {
    const t = trip.target;
    if (t.kind !== 'parkride') return walkTime;
    return relayDuration(t.relay.journeys, start + r.duration * 1000, walkTime);
  };

  // Coût du trajet (voiture) : carburant de la fiche voiture, ou électricité pour une électrique.
  const [ev] = useStored<EvModel | null>('zelo.ve', null);
  const [combustion, setCombustion] = useStored<Combustion | null>('zelo.carburant', null);
  const [chargeAt, setChargeAt] = useStored<ChargeAt>('zelo.recharge', 'base');
  const [people, setPeople] = useState(1);
  // Hauteur de « Mon véhicule » : un parking trop bas se voit dans la liste, mais ne se choisit pas.
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const hauteur = vehicle === 'car' ? (profil?.hauteur ?? null) : null;
  // Durée sur place : le prix du parking pour ce temps-là, pas seulement pour 1 h.
  const [stay, setStay] = useStored<number>(CLE_DUREE, 120);
  const target = trip.target;
  // Puce seulement pour un parking dont les tarifs sont relevés : sinon il n'y a rien à chiffrer.
  const stayPrice = target.kind === 'parking' && target.item.vehicle === 'car' && target.item.tariff ? prixSurPlace(target.item.tariff, stay) : undefined;
  const car = vehicle === 'car';
  const source: EnergySource | null = !car ? null : ev ? { kind: 'electric', at: chargeAt } : combustion ? { kind: 'fuel', fuel: combustion.fuel } : null;
  const origin = trip.routes[0]?.coordinates[0];
  const energy = useEnergyPrice(source, origin ? { lat: origin[1], lon: origin[0] } : null);
  const per100 = ev ? ev.kwhPer100km : combustion?.litresPer100;
  const costOf = car && energy && energy !== 'error' && per100 ? (meters: number) => tripCost(per100, energy.price, meters) : null;
  const costs = trip.routes.map((r) => (vehicle === 'bike' ? null : routeCost(costOf ? costOf(r.distance) : null, r.toll, people)));
  const cheapest = cheapestRoute(costs.map((x) => x?.total ?? null));

  const share = () => {
    const route = trip.routes[trip.selected];
    if (!route) return;
    const after = afterDrive(route);
    if (after === null) return void Share.share({ message: `Je pars pour ${trip.destination.name}.` });
    const eta = formatClock(new Date((trip.depart ?? Date.now()) + (route.duration + after) * 1000));
    void Share.share({ message: `J'arrive à ${trip.destination.name} vers ${eta}.` });
  };

  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const maxHeight = size === 'plein' ? height - insets.top - espace[2] : size === 'moyen' ? Math.round(height * 0.62) : undefined;
  const step = (d: 1 | -1) => onSize(SIZES[Math.max(0, Math.min(2, SIZES.indexOf(size) + d))]!);
  // Poignée : glisser vers le haut ou le bas change de cran ; toucher fait monter (plein : redescend).
  // La feuille suit le doigt (vers le bas librement, vers le haut en résistant), puis le changement
  // de hauteur se fait en ressort (layout) et le décalage revient à zéro.
  const offset = useSharedValue(0);
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const drag = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (_, g) => {
          offset.set(g.dy > 0 ? g.dy : g.dy * RESIST);
        },
        onPanResponderRelease: (_, g) => {
          const i = SIZES.indexOf(size);
          const flick = Math.abs(g.vy) > FLICK;
          const next =
            !flick && Math.abs(g.dy) < DRAG ? (i === 2 ? 1 : i + 1) : (flick ? g.vy : g.dy) < 0 ? Math.min(2, i + 1) : Math.max(0, i - 1);
          offset.set(withSpring(0, SPRING));
          onSize(SIZES[next]!);
        },
        onPanResponderTerminate: () => {
          offset.set(withSpring(0, SPRING));
        },
      }),
    [size, onSize, offset],
  );
  const route = trip.routes[trip.selected];
  const reduced = size === 'reduit';

  return (
    <Animated.View
      layout={LinearTransition.springify().damping(SPRING.damping).stiffness(SPRING.stiffness).mass(SPRING.mass)}
      style={[
        ios ? styles.cardIos : styles.cardAndroid,
        { backgroundColor: c.fond.surface, paddingBottom: espace[4] + (ios ? 0 : bottomInset), maxHeight },
        ios && { marginBottom: Math.max(espace[2], bottomInset - espace[3]) },
        follow,
      ]}
    >
      <View
        {...drag.panHandlers}
        style={styles.grip}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`Panneau ${SIZE_LABEL[size]}`}
        accessibilityHint="Balaie vers le haut ou le bas pour changer sa hauteur"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        <View style={[styles.handle, { backgroundColor: c.texte.tertiaire }]} />
      </View>
      <View style={styles.header}>
        <Text numberOfLines={1} style={[texte.titre, styles.title, { color: c.texte.principal }]}>
          {trip.destination.name}
        </Text>
        <RoundButton c={c} label="Partager mon heure d'arrivée" icon={{ ios: 'square.and.arrow.up', android: 'share' }} onPress={share} />
        <RoundButton c={c} label="Fermer" icon={{ ios: 'xmark', android: 'close' }} onPress={onClose} />
      </View>

      {reduced ? (
        <Animated.View key="reduit" entering={FadeIn.duration(220)}>
          <ZfeNotice
            zones={zones}
            trip={trip}
            vehicle={vehicle}
            options={options}
            arrive={start + (route?.duration ?? 0) * 1000}
            c={c}
            onPark={(target) => onChange({ target })}
          />
          {route ? (
            <RouteRow
              cheapest={trip.selected === cheapest}
              route={route}
              walk={afterDrive(route)}
              now={start}
              reports={reports}
              selected
              first
              cost={costs[trip.selected]?.text ?? null}
              c={c}
              onPress={() => onSize('moyen')}
              onGo={() => onGo(trip.selected)}
            />
          ) : (
            <ActivityIndicator style={styles.message} color={c.texte.tertiaire} />
          )}
        </Animated.View>
      ) : (
      <Animated.ScrollView key="complet" entering={FadeIn.duration(220)} style={styles.body} bounces={false} keyboardShouldPersistTaps="handled">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={styles.chipsRow}>
        <MenuView
          title="Véhicule"
          actions={VEHICLES.map(([id, title]) => ({ id, title, state: id === vehicle ? 'on' : 'off' }))}
          onPressAction={(e) => {
            const id = e.nativeEvent.event as Vehicle;
            if (id !== vehicle) onChange({ vehicle: id });
          }}
        >
          <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Véhicule">
            <SymbolView name={VEHICLE_ICON[vehicle]} tintColor={c.texte.principal} size={16} />
            <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{VEHICLES.find(([id]) => id === vehicle)?.[1]}</Text>
            <Chevron c={c} />
          </View>
        </MenuView>

        {/* Sans choix d'arrêt (« Y aller » vers une station, ou rien à proposer), pas de puce. */}
        {(trip.target.kind !== 'dropoff' || options.length > 1) && (
          <Pressable
            onPress={() => setChoosing((v) => !v)}
            disabled={options.length < 2}
            accessibilityRole="button"
            accessibilityLabel="Choisir où se garer"
            style={[styles.chip, { borderColor: c.fond.separateur }]}
          >
            <TargetIcon t={trip.target} c={c} size={16} />
            <Text numberOfLines={1} style={[texte.corpsFort, styles.chipText, { color: c.texte.principal }]}>
              {short(trip.target)}
            </Text>
            {options.length > 1 && <Chevron c={c} />}
          </Pressable>
        )}

        {car && stayPrice !== undefined && (
          <MenuView
            title="Sur place"
            actions={DUREES_SUR_PLACE.map((m) => ({ id: String(m), title: `${formatStay(m)} sur place`, state: m === stay ? 'on' : 'off' }))}
            onPressAction={(e) => setStay(Number(e.nativeEvent.event))}
          >
            <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Durée sur place">
              <Text style={[texte.corpsFort, { color: c.texte.principal, fontVariant: ['tabular-nums'] }]}>
                {stayPrice === null ? `${formatStay(stay)} sur place` : `${formatCents(stayPrice)} pour ${formatStay(stay)}`}
              </Text>
              <Chevron c={c} />
            </View>
          </MenuView>
        )}

        <MenuView
          title="Départ"
          actions={[
            ...DEPARTS.map((m) => ({
              id: String(m),
              title: m === 0 ? 'Maintenant' : `Dans ${m < 60 ? `${m} min` : `${m / 60} h`}`,
            })),
            // Le relais (tram, bus) dépend des horaires : pas d'heure de départ à prévoir sans eux.
            ...(target.kind === 'parkride' ? [] : [{ id: 'prevoir', title: 'Prévoir un trajet…' }]),
          ]}
          onPressAction={(e) => {
            const id = e.nativeEvent.event;
            const route = trip.routes[trip.selected];
            if (id === 'prevoir') {
              if (route) onPrevoir(route.duration + walkTime, arretLabel(target));
              return;
            }
            const m = Number(id);
            onChange({ depart: m === 0 ? null : Date.now() + m * 60_000 });
          }}
        >
          <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Heure de départ">
            <Text style={[texte.corpsFort, { color: c.texte.principal }]}>
              {trip.depart === null ? 'Maintenant' : `Départ ${formatClock(new Date(trip.depart))}`}
            </Text>
            <Chevron c={c} />
          </View>
        </MenuView>

        {!bike && (
          <MenuView
            title="Éviter"
            actions={AVOID.map(([id, title]) => ({ id, title, state: avoid.includes(id) ? 'on' : 'off' }))}
            onPressAction={(e) => {
              const id = e.nativeEvent.event as Avoid;
              onChange({ avoid: avoid.includes(id) ? avoid.filter((a) => a !== id) : [...avoid, id] });
            }}
          >
            <View
              style={[styles.chip, { borderColor: avoid.length ? c.action : c.fond.separateur }]}
              accessibilityRole="button"
              accessibilityLabel="Éviter les péages ou les autoroutes"
            >
              <Text style={[texte.corpsFort, { color: avoid.length ? c.action : c.texte.principal }]}>{avoidLabel(avoid)}</Text>
              <Chevron c={c} />
            </View>
          </MenuView>
        )}
      </ScrollView>

      {!choosing && vehicle === 'car' && (
        <BatteryNotice
          distance={trip.routes[trip.selected]?.distance ?? null}
          options={options}
          target={trip.target}
          c={c}
          onCharge={(target) => onChange({ target })}
        />
      )}
      {!choosing && car && (
        <CostNotice
          ev={ev}
          combustion={combustion}
          onCombustion={setCombustion}
          chargeAt={chargeAt}
          onChargeAt={setChargeAt}
          energy={energy}
          people={people}
          onPeople={setPeople}
          c={c}
        />
      )}
      {!choosing && (
        <WeatherNotice
          trip={trip}
          options={options}
          arrive={start + (trip.routes[trip.selected]?.duration ?? 0) * 1000}
          c={c}
          onPark={(target) => onChange({ target })}
        />
      )}
      {!choosing && (
        <ZfeNotice
          zones={zones}
          trip={trip}
          vehicle={vehicle}
          options={options}
          arrive={start + (trip.routes[trip.selected]?.duration ?? 0) * 1000}
          c={c}
          onPark={(target) => onChange({ target })}
        />
      )}

      {choosing ? (
        <View style={styles.list}>
          <Text style={[texte.petit, styles.caption, { color: c.texte.secondaire }]}>À l’arrivée</Text>
          {options.map((t) => {
            const on = sameTarget(t, trip.target);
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
                    {bas && t.kind !== 'dropoff' && t.kind !== 'charge' ? `Trop bas · ${formatMetres(t.item.maxHeight!)}` : detail(t, stay)}
                  </Text>
                </View>
                {on && <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={c.texte.principal} size={18} />}
              </Pressable>
            );
          })}
        </View>
      ) : trip.horsZone != null ? (
        // Maquette etats.html : le dire, et passer la main à l'app de cartes du téléphone.
        <View style={styles.horsZone}>
          <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{`Zelo ne guide pas encore jusqu’à ${trip.destination.name}`}</Text>
          <Text style={[texte.corps, { color: c.texte.secondaire }]}>
            {`${trip.horsZone ? `Pour l’instant, le guidage couvre ${trip.horsZone}. ` : ''}Ouvre ce trajet dans l’app de cartes de ton téléphone.`}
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
      ) : trip.loading && trip.routes.length === 0 ? (
        <ActivityIndicator style={styles.message} color={c.texte.tertiaire} />
      ) : (
        <View style={styles.routes}>
          {trip.routes.map((r, i) => (
            <RouteRow
              cheapest={i === cheapest}
              key={i}
              route={r}
              walk={afterDrive(r)}
              now={start}
              reports={reports}
              selected={i === trip.selected}
              first={i === 0}
              cost={costs[i]?.text ?? null}
              c={c}
              onPress={() => onSelect(i)}
              onGo={() => onGo(i)}
            />
          ))}
          <Areas areas={trip.routes[trip.selected]?.areas} c={c} />
        </View>
      )}
      </Animated.ScrollView>
      )}
    </Animated.View>
  );
}

const BATTERY_STEPS = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10];

/**
 * Voiture électrique renseignée (fiche voiture) : batterie estimée à l'arrivée avec l'itinéraire
 * choisi, à partir du niveau au départ. Trop basse, on propose de s'arrêter à une borne.
 */
function BatteryNotice(props: {
  distance: number | null;
  options: TripTarget[];
  target: TripTarget;
  c: Couleurs;
  onCharge: (t: TripTarget) => void;
}) {
  const { distance, options, target, c, onCharge } = props;
  const [ev] = useStored<EvModel | null>('zelo.ve', null);
  const [battery, setBattery] = useStored('zelo.batterie', 80);
  if (!ev || distance === null) return null;
  const left = Math.round(arrivalPercent(ev, battery, distance));
  const low = left < LOW_PERCENT;
  const charge = target.kind !== 'charge' ? options.find((t) => t.kind === 'charge') : undefined;
  return (
    <View style={[styles.notice, styles.noticeRow]}>
      <MenuView
        title="Batterie au départ"
        actions={BATTERY_STEPS.map((p) => ({ id: String(p), title: `${p} %`, state: p === battery ? 'on' : 'off' }))}
        onPressAction={(e) => setBattery(Number(e.nativeEvent.event))}
      >
        <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Batterie au départ">
          <SymbolView name={{ ios: 'battery.75percent', android: 'battery_5_bar' }} tintColor={c.texte.principal} size={16} />
          <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{`${battery} %`}</Text>
          <Chevron c={c} />
        </View>
      </MenuView>
      <Text style={[texte.secondaire, { color: low ? c.alerte.base : c.texte.secondaire }]}>
        {left <= 0 ? "Batterie insuffisante pour l'arrivée" : `≈ ${left} % à l'arrivée`}
      </Text>
      {low && charge && (
        <Pressable onPress={() => onCharge(charge)} accessibilityRole="button" style={[styles.chip, { borderColor: c.action }]}>
          <Text numberOfLines={1} style={[texte.corpsFort, styles.chipText, { color: c.action }]}>{`Recharger : ${short(charge)}`}</Text>
        </Pressable>
      )}
    </View>
  );
}

const PEOPLE = [1, 2, 3, 4, 5];
const CHARGE_AT: [ChargeAt, string][] = [
  ['base', `Chez moi · ${HOME_KWH.base.toFixed(2).replace('.', ',')} €/kWh`],
  ['creuses', `Chez moi, heures creuses · ${HOME_KWH.creuses.toFixed(2).replace('.', ',')} €/kWh`],
  ['borne', 'En borne · prix moyen autour de moi'],
];
const litres = (l: number) => `${String(l).replace('.', ',')} L/100 km`;
const unitPrice = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

/**
 * Coût du trajet en voiture : énergie au prix autour du départ, partagée entre les passagers.
 * Le carburant et la consommation sont demandés une fois et restent sur le téléphone ; une
 * électrique de la fiche voiture donne sa consommation.
 */
function CostNotice(props: {
  ev: EvModel | null;
  combustion: Combustion | null;
  onCombustion: (c: Combustion) => void;
  chargeAt: ChargeAt;
  onChargeAt: (a: ChargeAt) => void;
  energy: EnergyPrice;
  people: number;
  onPeople: (n: number) => void;
  c: Couleurs;
}) {
  const { ev, combustion, onCombustion, chargeAt, onChargeAt, energy, people, onPeople, c } = props;

  if (!ev && !combustion)
    return (
      <View style={styles.notice}>
        <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>Combien coûte ce trajet ? Ton carburant :</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {FUELS.map((f) => (
            <Pressable
              key={f.fuel}
              onPress={() => onCombustion({ fuel: f.fuel, litresPer100: f.litresPer100 })}
              accessibilityRole="button"
              style={[styles.chip, { borderColor: c.fond.separateur }]}
            >
              <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{f.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={[texte.petit, { color: c.texte.tertiaire }]}>Électrique : choisis ton modèle dans la fiche voiture.</Text>
      </View>
    );

  const unit = ev ? 'kWh' : 'L';
  return (
    <View style={[styles.notice, styles.noticeRow]}>
      {ev ? (
        <MenuView
          title="Recharge"
          actions={CHARGE_AT.map(([id, title]) => ({ id, title, state: id === chargeAt ? 'on' : 'off' }))}
          onPressAction={(e) => onChargeAt(e.nativeEvent.event as ChargeAt)}
        >
          <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Où je recharge">
            <SymbolView name={{ ios: 'bolt.fill', android: 'bolt' }} tintColor={c.texte.principal} size={14} />
            <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{chargeAt === 'borne' ? 'En borne' : chargeAt === 'creuses' ? 'Heures creuses' : 'Chez moi'}</Text>
            <Chevron c={c} />
          </View>
        </MenuView>
      ) : (
        combustion && (
          <>
            <MenuView
              title="Carburant"
              actions={FUELS.map((f) => ({ id: f.fuel, title: f.label, state: f.fuel === combustion.fuel ? 'on' : 'off' }))}
              onPressAction={(e) => onCombustion({ ...combustion, fuel: e.nativeEvent.event as Fuel })}
            >
              <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Carburant">
                <SymbolView name={{ ios: 'fuelpump.fill', android: 'local_gas_station' }} tintColor={c.texte.principal} size={14} />
                <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{fuelLabel(combustion.fuel)}</Text>
                <Chevron c={c} />
              </View>
            </MenuView>
            <MenuView
              title="Consommation"
              actions={LITRE_STEPS.map((l) => ({ id: String(l), title: litres(l), state: l === combustion.litresPer100 ? 'on' : 'off' }))}
              onPressAction={(e) => onCombustion({ ...combustion, litresPer100: Number(e.nativeEvent.event) })}
            >
              <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Consommation">
                <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{litres(combustion.litresPer100)}</Text>
                <Chevron c={c} />
              </View>
            </MenuView>
          </>
        )
      )}
      <MenuView
        title="Passagers, conducteur compris"
        actions={PEOPLE.map((n) => ({ id: String(n), title: n === 1 ? 'Seul' : `${n} personnes`, state: n === people ? 'on' : 'off' }))}
        onPressAction={(e) => onPeople(Number(e.nativeEvent.event))}
      >
        <View style={[styles.chip, { borderColor: c.fond.separateur }]} accessibilityRole="button" accessibilityLabel="Partager le coût entre les passagers">
          <SymbolView name={{ ios: 'person.2.fill', android: 'group' }} tintColor={c.texte.principal} size={14} />
          <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{people === 1 ? 'Seul' : `${people} pers.`}</Text>
          <Chevron c={c} />
        </View>
      </MenuView>
      <Text style={[texte.secondaire, { color: c.texte.secondaire, fontVariant: ['tabular-nums'] }]}>
        {energy === undefined
          ? 'Prix en cours…'
          : energy === 'error'
            ? 'Prix indisponible, vérifie ta connexion'
            : energy === null
              ? 'Aucun prix publié autour de toi'
              : `${unitPrice.format(energy.price)} €/${unit} · ${energy.where}`}
      </Text>
    </View>
  );
}

/**
 * Pluie ou gel à l'arrivée (prévision Météo-France via Open-Meteo) : propose un parking à
 * l'abri si l'arrêt choisi ne l'est pas. Sans prévision, rien.
 */
function WeatherNotice(props: { trip: Trip; options: TripTarget[]; arrive: number; c: Couleurs; onPark: (t: TripTarget) => void }) {
  const { trip, options, arrive, c, onPark } = props;
  const stop = targetPoint(trip.target, trip.destination);
  // Une demande par quart d'heure d'arrivée et par arrêt, pas à chaque seconde du compte à rebours.
  const slot = Math.round(arrive / 900_000);
  const [weather, setWeather] = useState<{ outlook: Outlook | null; vigilance: Vigilance | null } | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    getWeather(stop, slot * 900_000, ctl.signal).then(setWeather, () => setWeather(null));
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop.lat, stop.lon, slot]);
  const outlook = weather?.outlook;
  const vigilance = weather?.vigilance && (
    <View style={[styles.notice, styles.noticeRow]} accessible accessibilityLabel={`Vigilance ${weather.vigilance.color} Météo-France`}>
      <View style={[styles.dot, { backgroundColor: VIGILANCE_COLOR[weather.vigilance.color] }]} />
      <Text style={[texte.corps, { color: c.texte.principal }]}>
        {`Vigilance ${weather.vigilance.color} · ${weather.vigilance.phenomena.join(', ')}`}
      </Text>
    </View>
  );
  if (!outlook || (!outlook.rain && !outlook.cold) || sheltered(trip.target)) return vigilance ?? null;
  const shelter = options.find(sheltered);
  const label = outlook.rain ? "Pluie prévue à l'arrivée" : `Gel possible à l'arrivée (${Math.round(outlook.temperature)} °C)`;
  return (
    <>
      {vigilance}
      <View style={[styles.notice, styles.noticeRow]}>
        <SymbolView
          name={outlook.rain ? { ios: 'cloud.rain.fill', android: 'rainy' } : { ios: 'snowflake', android: 'ac_unit' }}
          tintColor={c.texte.secondaire}
          size={18}
        />
        <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>{label}</Text>
        {shelter && (
          <Pressable onPress={() => onPark(shelter)} accessibilityRole="button" style={[styles.chip, { borderColor: c.action }]}>
            <Text numberOfLines={1} style={[texte.corpsFort, styles.chipText, { color: c.action }]}>{`À l'abri : ${short(shelter)}`}</Text>
          </Pressable>
        )}
      </View>
    </>
  );
}

/** Couleurs officielles de la carte de vigilance. */
const VIGILANCE_COLOR = { jaune: '#FFE600', orange: '#FF8C00', rouge: '#E4002B' } as const;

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
          {`${stopZone ? 'Ton arrêt est dans' : 'Ton trajet traverse'} la ${zone.name}. Ta vignette Crit'Air ?`}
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
  const hours = rule.hours && rule.hours !== '24/7' ? ` (${rule.hours})` : '';
  // Horaires compris et hors plage à l'arrivée : on le dit sans alerter. Format inconnu (null) :
  // la règle est tenue pour permanente, horaires affichés.
  if (ruleActive(rule.hours, arrive) === false)
    return (
      <View style={styles.notice}>
        <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>
          {`${critairLabel(vignette)} : interdite dans la ${zone.name}${hours}, mais pas à ton heure d’arrivée.`}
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
            <Text numberOfLines={1} style={[texte.corpsFort, styles.chipText, { color: c.action }]}>{`Me garer hors zone : ${short(outside)}`}</Text>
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

function RouteRow(props: {
  route: Route;
  /** Après la conduite (s) ; null : plus de départ en tram à l'arrivée au relais. */
  walk: number | null;
  now: number;
  reports: Report[];
  selected: boolean;
  first: boolean;
  /** Coût (énergie et péage), déjà mis en forme ; null s'il n'est pas connu. */
  cost: string | null;
  cheapest: boolean;
  c: Couleurs;
  onPress: () => void;
  onGo: () => void;
}) {
  const { route, walk, now, reports, selected, first, cost, cheapest, c, onPress, onGo } = props;
  // Le premier signalement gênant rencontré sur ce trajet.
  const hit = useMemo(() => {
    const cum = cumulative(route.coordinates);
    return along(route, cum, reports.filter((r) => BLOCKING.has(r.kind))).sort((a, b) => a.along - b.along)[0];
  }, [route, reports]);
  // Temps de Valhalla sans trafic : une heure approchée, pas une promesse.
  const eta = walk === null ? null : formatClock(new Date(now + (route.duration + walk) * 1000));
  const km = (route.distance / 1000).toFixed(1).replace('.', ',');

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} style={[styles.route, !first && { borderTopColor: c.fond.separateur, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <View style={styles.flex}>
        <Text style={[styles.duration, { color: c.texte.principal }]}>{formatDuration(route.duration + (walk ?? 0))}</Text>
        <Text style={[texte.secondaire, { color: eta ? c.texte.secondaire : c.alerte.base, fontVariant: ['tabular-nums'] }]}>
          {eta ? `Arrivée vers ${eta} · ${km} km` : `Jusqu’au relais · plus de tram à l’arrivée · ${km} km`}
        </Text>
        {cost && (
          <Text numberOfLines={2} style={[texte.secondaire, { color: cheapest ? c.action : c.texte.secondaire, fontVariant: ['tabular-nums'] }]}>
            {(cheapest ? 'Le moins cher · ' : '') + cost}
          </Text>
        )}
        {!!route.areas?.length && (
          <Text numberOfLines={1} style={[texte.secondaire, { color: c.texte.secondaire }]}>
            {`${route.areas.length} aire${route.areas.length > 1 ? 's' : ''} · première à ${formatDistance(route.areas[0].along)}`}
          </Text>
        )}
        {hit && (
          <View style={styles.report}>
            <View style={[styles.dot, { backgroundColor: REPORT_META[hit.item.kind].couleur }]} />
            <Text numberOfLines={1} style={[texte.secondaire, { color: c.texte.secondaire }]}>
              {REPORT_META[hit.item.kind].label + (hit.street ? ` · ${hit.street}` : '')}
            </Text>
          </View>
        )}
      </View>
      <Pressable
        onPress={onGo}
        accessibilityRole="button"
        accessibilityLabel={`Y aller, ${formatDuration(route.duration + (walk ?? 0))}`}
        style={({ pressed }) => [
          styles.go,
          { backgroundColor: selected ? c.texte.principal : c.fond.attenue, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={[texte.corpsFort, { color: selected ? c.texte.inverse : c.texte.principal }]}>Y aller</Text>
      </Pressable>
    </Pressable>
  );
}

/** Aires du trajet choisi : où s'arrêter, ce qu'on y trouve, le prix du plein et les bornes libres. */
function Areas({ areas, c }: { areas: Area[] | undefined; c: Couleurs }) {
  if (!areas?.length) return null;
  return (
    <View style={[styles.areas, { borderTopColor: c.fond.separateur }]}>
      <Text style={[texte.petit, styles.caption, { color: c.texte.secondaire }]}>Aires sur le trajet</Text>
      {areas.map((a) => {
        const facts = [formatDistance(a.along), areaFuel(a), areaCharge(a)].filter(Boolean).join(' · ');
        return (
          <View key={a.id} style={styles.area} accessible accessibilityLabel={`${areaName(a)}, ${facts}. ${areaServices(a)}`}>
            <Text numberOfLines={1} style={[texte.corpsFort, { color: c.texte.principal }]}>
              {areaName(a)}
            </Text>
            <Text numberOfLines={1} style={[texte.secondaire, { color: c.texte.secondaire, fontVariant: ['tabular-nums'] }]}>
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

function Chevron({ c }: { c: Couleurs }) {
  return <SymbolView name={{ ios: 'chevron.down', android: 'expand_more' }} tintColor={c.texte.secondaire} size={14} />;
}

const VEHICLES: [Vehicle, string][] = [
  ['car', 'Voiture'],
  ['moto', 'Moto'],
  ['bike', 'Vélo'],
];

const VEHICLE_ICON: Record<Vehicle, SymbolViewProps['name']> = {
  car: { ios: 'car.fill', android: 'directions_car' },
  moto: { ios: 'motorcycle', android: 'two_wheeler' },
  bike: { ios: 'bicycle', android: 'directions_bike' },
};

const AVOID: [Avoid, string][] = [
  ['tolls', 'Péages'],
  ['highways', 'Autoroutes'],
];

function avoidLabel(avoid: readonly Avoid[]) {
  const tolls = avoid.includes('tolls');
  const highways = avoid.includes('highways');
  if (tolls && highways) return 'Sans péage ni autoroute';
  if (tolls) return 'Sans péage';
  if (highways) return 'Sans autoroute';
  return 'Éviter';
}

function RoundButton(props: { c: Couleurs; label: string; icon: { ios: 'xmark' | 'square.and.arrow.up'; android: 'close' | 'share' }; onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      hitSlop={6}
      style={({ pressed }) => [styles.round, { backgroundColor: props.c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
    >
      <SymbolView name={props.icon} tintColor={props.c.texte.principal} size={16} />
    </Pressable>
  );
}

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
      ? 'Relais + transports'
      : t.kind === 'parking'
        ? parkingName(t.item)
        : stationName(t.item.name, t.item.operator);

const title = (t: TripTarget) =>
  t.kind === 'dropoff'
    ? 'Me déposer à l’entrée'
    : t.kind === 'parking'
      ? parkingName(t.item)
      : t.kind === 'parkride'
        ? `${t.item.name || 'Parking relais'} + ${t.relay.journeys[0] ? linesLabel(t.relay.journeys[0]).toLowerCase() : 'transports'}`
        : `${stationName(t.item.name, t.item.operator)} · ${Math.round(t.item.maxPowerKw)} kW`;

/** « Parking d'Erlon, puis 4 min à pied » ; « Dépose à l'entrée ». */
const arretLabel = (t: TripTarget) =>
  t.kind === 'dropoff' ? 'Dépose à l’entrée' : `${short(t)}, puis ${walkingMinutes(t.walk)} min à pied`;

function detail(t: TripTarget, stay: number) {
  if (t.kind === 'dropoff') return 'Pas de stationnement';
  const walk = `${walkingMinutes(t.walk)} min à pied`;
  if (t.kind === 'parkride') {
    const j = t.relay.journeys[0];
    return j ? `${linesLabel(j)} jusqu'à ${stopName(j.legs.at(-1)!.to.name)}, puis ${walk}` : walk;
  }
  if (t.kind === 'charge') {
    // Comme sur la carte : sans état publié depuis 1 h, on ne compte pas les points libres.
    const { available: n, observedAt } = t.item;
    const frais = n !== null && observedAt !== null && Date.now() - Date.parse(observedAt) <= 60 * 60_000;
    return frais ? `${n} libre${n > 1 ? 's' : ''} · ${walk}` : walk;
  }
  if (t.kind === 'parking' && t.item.vehicle !== 'car') {
    const places = t.item.capacity ? `${t.item.capacity} places` : null;
    return [places, t.item.covered ? 'Abrité' : null, walk].filter(Boolean).join(' · ');
  }
  const price = prixSurPlace(t.item.tariff, stay);
  if (price !== null) return `${formatStay(stay)} : ${formatCents(price)} · ${walk}`;
  const first = t.item.tariff?.prices[0];
  if (first) return `${formatStay(first.minutes)} : ${formatCents(first.cents)} · ${walk}`;
  return t.item.fee === false ? `Gratuit · ${walk}` : walk;
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 20, shadowOffset: { width: 0, height: -2 }, elevation: 8 };

const styles = StyleSheet.create({
  notice: { marginHorizontal: espace[4], marginBottom: espace[2], padding: espace[3], borderRadius: rayon.s, gap: espace[2] },
  noticeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espace[3] },
  cardIos: { marginHorizontal: espace[2], borderRadius: 34, paddingHorizontal: espace[4], ...shadow },
  cardAndroid: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: espace[4], ...shadow },
  // Poignée : 44 pt de haut pour le doigt, la barre visible au centre.
  grip: { height: 44, alignItems: 'center', justifyContent: 'center', marginBottom: espace[1] },
  handle: { width: 36, height: 5, borderRadius: 3, opacity: 0.5 },
  body: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: espace[2] },
  title: { flex: 1 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chips: { marginTop: espace[3], marginHorizontal: -espace[4], flexGrow: 0 },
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
  list: { marginTop: espace[3] },
  caption: { marginBottom: espace[1] },
  option: { flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingHorizontal: espace[3], paddingVertical: espace[2], borderRadius: rayon.s },
  message: { paddingVertical: espace[5] },
  routes: { marginTop: espace[2] },
  areas: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: espace[3], marginTop: espace[1] },
  area: { paddingVertical: espace[2], gap: 2 },
  route: { flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingVertical: espace[3] },
  flex: { flex: 1 },
  duration: { fontFamily: police, fontSize: 22, lineHeight: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
  report: { flexDirection: 'row', alignItems: 'center', gap: espace[2], marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  go: { height: 44, paddingHorizontal: espace[5], borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
  horsZone: { gap: espace[2], paddingVertical: espace[4] },
  cartes: { minHeight: 52, marginTop: espace[2], borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
});

