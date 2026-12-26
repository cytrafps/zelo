import { BottomSheet, Button, Column, Host, List, ListItem, Row, Text } from '@expo/ui';
import { useState } from 'react';
import { Linking } from 'react-native';

import { type Booking, type ChargePoint, type ChargeStation, type FuelStation, type Parking, type ReportKind } from '@/api/zelo';
import { fuelLabel, type Combustion, type Fuel } from '@/utils/cost';
import { ageJours, ancien, CLE_PLEIN, datePrix, ouverteProche, PLEIN_DEFAUT, verdictDetour } from '@/utils/detour';
import { fermee } from '@/utils/prix-carte';
import { formatHoraires } from '@/utils/horaires';
import { REPORT_META, texte, useTheme, type Couleurs } from '@/theme';
import { fitsCar, stationName } from '@/utils/charge';
import type { EvModel } from '@/utils/ev';
import { useChargePoints } from '@/hooks/use-charge-points';
import { useNow } from '@/hooks/use-now';
import { useStored } from '@/hooks/use-stored';
import { CLE_PROFIL, ligneHauteur, type ProfilVehicule } from '@/utils/vehicules';
import { acces, guichet } from '@/utils/reserver';
import { FICHE } from '@/utils/signaler';
import { CLE_DUREE } from '@/utils/stationnement';
import { distance, formatDistance, type LatLon } from '@/utils/geo';
import { badge, BADGE_LABEL, headline, RELIABILITY_MIN_CHECKS, POINT_STATE, proofLine, reliabilityLine, type Badge } from '@/utils/trust';
import { formatCents, formatChargePrice, formatPrice, formatStay, FUEL_ORDER, SOCKET_LABEL } from '@/utils/format';

export type Selection =
  | { kind: 'fuel'; item: FuelStation }
  | { kind: 'charge'; item: ChargeStation }
  | { kind: 'parking'; item: Parking };

type Props = {
  selection: Selection | null;
  /** Bornes chargées autour : la plus proche vérifiée est proposée quand celle-ci est douteuse. */
  nearby?: readonly ChargeStation[];
  /** Stations chargées autour : la plus proche sert de référence au verdict « vaut le détour ». */
  fuelNearby?: readonly FuelStation[];
  /** Position GPS ; sans elle, pas de verdict (le détour part de là où l'on est). */
  from?: LatLon | null;
  onDismiss: () => void;
  onGo: (s: Selection) => void;
  /** Signaler un problème sur ce lieu (borne en panne, station à sec), à l'arrêt. */
  onReport: (kind: ReportKind, at: LatLon) => void;
};

export function PlaceSheet({ selection, nearby = [], fuelNearby = [], from = null, onDismiss, onGo, onReport }: Props) {
  const { c, dark } = useTheme();
  // On garde le dernier contenu affiché pendant l'animation de fermeture.
  const [shown, setShown] = useState(selection);
  if (selection && selection !== shown) setShown(selection);
  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={selection !== null} onDismiss={onDismiss} snapPoints={['half', 'full']}>
        {shown?.kind === 'fuel' && (
          <FuelDetails
            s={shown.item}
            nearby={fuelNearby}
            from={from}
            c={c}
            onGo={() => onGo(shown)}
            onPick={(item) => onGo({ kind: 'fuel', item })}
          />
        )}
        {shown?.kind === 'charge' && (
          <ChargeDetails
            s={shown.item}
            nearby={nearby}
            c={c}
            onGo={() => onGo(shown)}
            onPick={(item) => onGo({ kind: 'charge', item })}
          />
        )}
        {shown?.kind === 'parking' && <ParkingDetails p={shown.item} c={c} onGo={() => onGo(shown)} />}
        {shown && shown.kind !== 'parking' && (
          <Column spacing={0} style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
            {FICHE[shown.kind].map((k) => (
              <Button key={k} variant="text" label={`Signaler : ${REPORT_META[k].label.toLowerCase()}`} onPress={() => onReport(k, shown.item)} />
            ))}
          </Column>
        )}
      </BottomSheet>
    </Host>
  );
}

function Header({ title, subtitle, c, onGo }: { title: string; subtitle: string; c: Couleurs; onGo: () => void }) {
  return (
    <Column spacing={12} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 }}>
      <Column spacing={4}>
        <Text numberOfLines={2} textStyle={{ ...texte.titre, color: c.texte.principal }}>
          {title}
        </Text>
        <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{subtitle}</Text>
      </Column>
      <Button label="Y aller" onPress={onGo} />
    </Column>
  );
}

/**
 * Fiche station (maquette prix-justes.html, V4) : une information par ligne. Le verdict ne s'affiche
 * que s'il change la décision ; un prix de plus de 7 jours est en gris, avec son âge une seule fois.
 */
function FuelDetails({
  s,
  nearby,
  from,
  c,
  onGo,
  onPick,
}: {
  s: FuelStation;
  nearby: readonly FuelStation[];
  from: LatLon | null;
  c: Couleurs;
  onGo: () => void;
  onPick: (s: FuelStation) => void;
}) {
  const [combustion] = useStored<Combustion | null>('zelo.carburant', null);
  const [plein] = useStored<number>(CLE_PLEIN, PLEIN_DEFAUT);
  const now = useNow();
  const out = s.outOfStock ?? {};
  const fuels = [...Object.keys(s.prices), ...Object.keys(out)].sort((a, b) => rank(a) - rank(b));
  const age = (fuel: string) => (fuel in s.prices && ancien(datePrix(s, fuel), now) ? ageJours(datePrix(s, fuel), now) : null);
  const ages = Object.keys(s.prices).map(age);
  // Tous anciens et du même âge : une fois, dans la ligne d'état.
  const ageCommun = ages.length > 0 && ages.every((a) => a !== null && a === ages[0]) ? ages[0] : null;
  const verdict =
    combustion && from ? verdictDetour(s, nearby, { fuel: combustion.fuel, litresPer100: combustion.litresPer100, plein, depuis: from, now }) : null;
  const ferme = s.open === false;
  // Fermée : la station ouverte la plus proche, qui vend ton carburant, passe en bouton principal.
  const ouverte = ferme ? ouverteProche(s, nearby, combustion?.fuel ?? null, from ?? s) : null;
  // La nuit, d'autres stations autour sont fermées : une station à carte 24 h/24 le dit.
  const nuit = !ferme && s.automate === true && nearby.some((o) => o.id !== s.id && o.open === false);
  // Une seule ligne d'état (maquette prix-justes.html V6), par ordre d'importance.
  const etat: { texte: string; couleur: string; fort?: boolean } | null = ferme
    ? { texte: fermee(s.opensAt, now), couleur: c.alerte.base, fort: true }
    : verdict?.vaut
      ? { texte: `Vaut le détour\u00a0: ${euros.format(Math.round(verdict.gain * 10) / 10)}\u00a0€ d’économie sur le plein`, couleur: c.recharge.texte, fort: true }
      : verdict
        ? { texte: 'Ne vaut pas le détour', couleur: c.texte.secondaire }
        : ageCommun !== null
          ? { texte: `Prix relevés il y a ${ageCommun} jours`, couleur: c.texte.secondaire }
          : nuit
            ? { texte: 'Carte bancaire 24\u00a0h/24', couleur: c.texte.secondaire }
            : null;
  const subtitle = [s.city || null, from ? `à ${formatDistance(distance(from, s))}` : null].filter(Boolean).join(', ');
  const autre = ouverte ?? (verdict && !verdict.vaut ? { s: verdict.plutot, metres: verdict.metres } : null);
  const allerChez = autre && (
    <Button
      {...(ferme ? {} : { variant: 'outlined' as const })}
      label={`Aller à ${autre.s.address || 'la station la plus proche'}, à ${formatDistance(autre.metres)}`}
      onPress={() => onPick(autre.s)}
    />
  );
  return (
    <>
      <Column spacing={12} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 }}>
        <Column spacing={4}>
          <Text numberOfLines={2} textStyle={{ ...texte.titre, color: c.texte.principal }}>
            {s.address || 'Station-service'}
          </Text>
          {!!subtitle && <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{subtitle}</Text>}
        </Column>
        {etat && <Text textStyle={{ ...(etat.fort ? texte.corpsFort : texte.corps), color: etat.couleur }}>{etat.texte}</Text>}
        {ferme && allerChez}
        <Button {...(ferme && allerChez ? { variant: 'outlined' as const } : {})} label="Y aller" onPress={onGo} />
        {!ferme && allerChez}
      </Column>
      <List>
        {fuels.length === 0 ? (
          <ListItem>
            <Text textStyle={{ ...texte.corps, color: c.texte.secondaire }}>Aucun prix publié</Text>
          </ListItem>
        ) : (
          fuels.map((fuel) => {
            const jours = age(fuel);
            return (
              <ListItem
                key={fuel}
                supportingText={jours !== null && ageCommun === null ? `Relevé il y a ${jours} jours` : undefined}
                trailing={
                  fuel in out ? (
                    <Text textStyle={{ ...texte.corps, color: c.texte.secondaire }}>En rupture</Text>
                  ) : (
                    // Le gris ne veut dire qu'une chose : un prix ancien.
                    <Text textStyle={{ ...(jours === null ? texte.corpsFort : texte.corps), color: jours === null ? c.texte.principal : c.texte.secondaire }}>
                      {formatPrice(s.prices[fuel])}
                    </Text>
                  )
                }
              >
                <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{fuelLabel(fuel as Fuel)}</Text>
              </ListItem>
            );
          })
        )}
      </List>
      <Column style={{ paddingHorizontal: 8, paddingVertical: 8 }}>
        <Button variant="text" label="Signaler une erreur de prix" onPress={() => void Linking.openURL(SIGNAL_CONSO)} />
      </Column>
    </>
  );
}

/** Service de la DGCCRF, qui contrôle les écarts entre la pompe et le site officiel des prix. */
const SIGNAL_CONSO = 'https://signal.conso.gouv.fr/';

const euros = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function ChargeDetails({
  s,
  nearby,
  c,
  onGo,
  onPick,
}: {
  s: ChargeStation;
  nearby: readonly ChargeStation[];
  c: Couleurs;
  onGo: () => void;
  onPick: (s: ChargeStation) => void;
}) {
  const [ev] = useStored<EvModel | null>('zelo.ve', null);
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const points = useChargePoints(s.id);
  const now = useNow();
  const b = badge(s.trust, now);
  // Douteuse ou inconnue : toujours une solution, la borne vérifiée libre la plus proche.
  const backup =
    b === 'doute' || b === 'inc'
      ? nearby
          .filter((o) => o.id !== s.id && !o.reserved && fitsCar(o.sockets, ev?.ports) && o.trust?.state === 'libre' && badge(o.trust, now) === 'ok')
          .map((o) => ({ o, d: distance(s, o) }))
          .filter(({ d }) => d <= 1500)
          .sort((x, y) => x.d - y.d)[0]
      : undefined;
  const first = points?.[0];
  const reliability = (first?.operatorChecks ?? 0) >= RELIABILITY_MIN_CHECKS ? first?.operatorReliability : undefined;
  return (
    <>
      <Header
        title={stationName(s.name, s.operator)}
        subtitle={[
          s.operator || 'Opérateur inconnu',
          `${Math.round(s.maxPowerKw)} kW`,
          s.reserved ? 'Accès réservé' : null,
          fitsCar(s.sockets, ev?.ports) ? null : 'Prise incompatible',
        ]
          .filter(Boolean)
          .join(', ')}
        c={c}
        onGo={onGo}
      />
      <Column spacing={6} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <Row spacing={10} alignment="center">
          <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>{headline(s.trust, b)}</Text>
          {b && <TrustBadge b={b} c={c} />}
        </Row>
        <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{proofLine(s.trust, now)}</Text>
        {s.operator && reliability !== undefined && (s.trust?.evidence ?? 0) > 0 && (
          <Text textStyle={{ ...texte.petit, color: c.texte.tertiaire }}>{`${s.operator} : ${reliabilityLine(reliability).toLowerCase()}`}</Text>
        )}
        {backup && (
          // Contour : « Y aller » reste le seul bouton plein de la fiche.
          <Button
            variant="outlined"
            label={`Aller à ${stationName(backup.o.name, backup.o.operator)}, libre et vérifiée, à ${formatDistance(backup.d)}`}
            onPress={() => onPick(backup.o)}
          />
        )}
      </Column>
      <List>
        {points?.map((p, i) => (
          <ListItem
            key={p.id}
            trailing={
              <Text textStyle={{ ...texte.corpsFort, color: pointColor(p, c) }}>{POINT_STATE[p.trust.state]}</Text>
            }
          >
            <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{`Point ${i + 1}, ${Math.round(p.powerKw)} kW`}</Text>
          </ListItem>
        ))}
        {s.price && (
          <ListItem
            trailing={<Text textStyle={{ ...texte.corpsFort, color: c.texte.principal }}>{formatChargePrice(s.price)}</Text>}
          >
            <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{s.price.free ? 'Tarif' : 'Tarif sans abonnement'}</Text>
          </ListItem>
        )}
        {s.card && (
          <ListItem trailing={<Text textStyle={{ ...texte.corps, color: c.texte.secondaire }}>Acceptée</Text>}>
            <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>Carte bancaire</Text>
          </ListItem>
        )}
        <ListItem
          trailing={
            <Text textStyle={{ ...texte.corps, color: c.texte.secondaire }}>
              {s.sockets.map((k) => SOCKET_LABEL[k] ?? k).join(', ') || '—'}
            </Text>
          }
        >
          <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{s.sockets.length > 1 ? 'Connecteurs' : 'Connecteur'}</Text>
        </ListItem>
        {chargeFacts(s, profil).map(([label, value, bas]) => (
          <ListItem key={label} trailing={<Text textStyle={{ ...texte.corps, color: bas ? c.alerte.base : c.texte.secondaire }}>{value}</Text>}>
            <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{label}</Text>
          </ListItem>
        ))}
      </List>
    </>
  );
}

/** « ✓ Vérifiée » : un glyphe par badge, la couleur ne porte jamais seule l'information. */
function TrustBadge({ b, c }: { b: Badge; c: Couleurs }) {
  const [fg, bg] = b === 'ok' ? [c.recharge.texte, c.recharge.doux] : b === 'doute' ? [c.doute.base, c.doute.doux] : [c.texte.secondaire, c.fond.attenue];
  return (
    <Row style={{ backgroundColor: bg, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text textStyle={{ ...texte.secondaire, fontWeight: '600', color: fg }}>{`${GLYPH[b]} ${BADGE_LABEL[b]}`}</Text>
    </Row>
  );
}

const GLYPH: Record<Badge, string> = { ok: '✓', doute: '!', inc: '?' };

const pointColor = (p: ChargePoint, c: Couleurs) =>
  p.trust.state === 'libre' ? c.recharge.texte : p.trust.state === 'en_panne' ? c.alerte.base : p.trust.state === 'occupee' ? c.texte.principal : c.texte.secondaire;

const PLACEMENT = {
  voirie: 'Sur la voie',
  parking: 'Dans un parking',
  'parking-clients': 'Parking réservé aux clients',
  'recharge-rapide': 'Station de recharge rapide',
} as const;

/** Ce qui décide si l'on peut s'y arrêter : accès, emplacement, hauteur, PMR, deux-roues, réservation. */
function chargeFacts(s: ChargeStation, profil: ProfilVehicule | null): Fact[] {
  const rows: Fact[] = [];
  if (s.reserved) rows.push(['Accès', 'Réservé (clients, flotte)']);
  if (s.placement) rows.push(['Emplacement', PLACEMENT[s.placement]]);
  if (s.maxHeight !== null) rows.push(heightFact(profil, s.maxHeight));
  if (s.pmr !== null) rows.push(['Accès PMR', s.pmr ? 'Oui' : 'Non']);
  if (s.twoWheels) rows.push(['Deux-roues', 'Adaptée']);
  if (s.bookable) rows.push(['Réservation', 'Possible']);
  return rows;
}

const PARKING_KIND = {
  surface: 'Parking en surface',
  'multi-storey': 'Parking à étages',
  underground: 'Parking souterrain',
  street: 'Stationnement le long de la voie',
} as const;

/**
 * « Place garantie à l'avance » (maquette reserver.html, V3), après les tarifs : de quoi comparer et
 * entrer, puis la page de la plateforme. Zelo ne réserve pas et n'encaisse rien.
 */
function BookingBlock({ b, tariff, c }: { b: Booking; tariff: Parking['tariff']; c: Couleurs }) {
  const [stay] = useStored<number>(CLE_DUREE, 120);
  const compare = guichet(tariff, stay, b.platform);
  const lignes = [b.entrance, ...acces(b.platform), b.night].filter((l): l is string => !!l);
  return (
    // Pas de marge dans les styles d'@expo/ui : la colonne extérieure fait l'écart, l'intérieure le fond.
    <Column style={{ paddingHorizontal: 20, paddingTop: 16 }}>
      <Column spacing={10} style={{ padding: 16, borderRadius: 16, backgroundColor: c.fond.attenue }}>
        <Text textStyle={{ ...texte.corpsFort, color: c.texte.principal }}>Place garantie à l’avance</Text>
        <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
          {`Réservation, paiement et annulation sur ${b.platform}. Zelo ne perçoit rien sur cette réservation.`}
        </Text>
        {compare && <Text textStyle={{ ...texte.secondaire, color: c.texte.principal }}>{compare}</Text>}
        {lignes.map((l) => (
          <Text key={l} textStyle={{ ...texte.secondaire, color: c.texte.principal }}>
            {l}
          </Text>
        ))}
        <Button label={`Réserver sur ${b.platform}`} variant="outlined" onPress={() => void Linking.openURL(b.url)} />
      </Column>
    </Column>
  );
}

/** Libellé, valeur, et vrai quand la valeur doit ressortir (« Trop bas »). */
type Fact = [label: string, value: string, alert?: boolean];

const heightFact = (profil: ProfilVehicule | null, limit: number): Fact => {
  const { valeur, bas } = ligneHauteur(profil, limit);
  return ['Hauteur max.', valeur, bas];
};

function ParkingDetails({ p, c, onGo }: { p: Parking; c: Couleurs; onGo: () => void }) {
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const rows: Fact[] = [
    ['Places', p.capacity === null ? 'Non renseigné' : String(p.capacity)],
  ];
  if (p.tariff) {
    if (p.tariff.free > 0) rows.push([formatStay(p.tariff.free), 'Offertes']);
    for (const { minutes, cents } of p.tariff.prices) rows.push([formatStay(minutes), formatCents(cents)]);
  } else rows.push(['Tarif', p.fee === null ? 'Non renseigné' : p.fee ? 'Payant' : 'Gratuit']);
  if (p.maxHeight !== null) rows.push(heightFact(profil, p.maxHeight));
  if (p.disabled !== null) rows.push(['Places PMR', String(p.disabled)]);
  if (p.charging !== null) rows.push(['Places avec recharge', String(p.charging)]);
  // Horaires d'OSM écrits en français ; format inconnu : la ligne n'apparaît pas (#364).
  const horaires = p.openingHours ? formatHoraires(p.openingHours) : null;
  if (horaires) rows.push(['Horaires', horaires]);
  else if (p.booking?.hours) rows.push(['Horaires', p.booking.hours]);

  const subtitle = [p.operator || null, p.parkRide ? 'Parc relais' : null, p.name ? PARKING_KIND[p.kind] : null]
    .filter(Boolean)
    .join(', ');
  return (
    <>
      <Header title={p.name || PARKING_KIND[p.kind]} subtitle={subtitle || 'Parking public'} c={c} onGo={onGo} />
      <List>
        {rows.map(([label, value, alert]) => (
          <ListItem key={label} trailing={<Text textStyle={{ ...texte.corps, color: alert ? c.alerte.base : c.texte.secondaire }}>{value}</Text>}>
            <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{label}</Text>
          </ListItem>
        ))}
      </List>
      {p.booking && <BookingBlock b={p.booking} tariff={p.tariff} c={c} />}
      <Column style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
        <Text textStyle={{ ...texte.petit, color: c.texte.tertiaire }}>
          {p.tariff
            ? `Tarifs relevés le ${checkedDate(p.tariff.checked)} sur le site de l’exploitant ; seuls ceux affichés sur place font foi. Données © contributeurs OpenStreetMap`
            : 'Données © contributeurs OpenStreetMap'}
        </Text>
      </Column>
    </>
  );
}

const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const checkedDate = (iso: string) => day.format(new Date(`${iso}T12:00:00`));

const rank = (fuel: string) => {
  const i = FUEL_ORDER.indexOf(fuel);
  return i === -1 ? FUEL_ORDER.length : i;
};
