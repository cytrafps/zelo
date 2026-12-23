import { GeoJSONSource, Layer, type GeoJSONSourceProps } from '@maplibre/maplibre-react-native';
import { useMemo } from 'react';

import type { ChargeStation, FuelStation, Parking, Report } from '@/api/zelo';
import { REPORT_META, type Couleurs } from '@/theme';
import { allOutOfOrder, fitsCar } from '@/utils/charge';
import { badge, freeShown } from '@/utils/trust';
import { ancien, datePrix } from '@/utils/detour';
import { etiquette, type Mode } from '@/utils/prix-carte';
import { formatMetres, passeSous } from '@/utils/vehicules';

import { BADGE_OFFSET, chargePin, fuelPin, PIN_MIN_ZOOM, reportPin, TEXT_OFFSET } from './pins';

type Press = NonNullable<GeoJSONSourceProps['onPress']>;

const point = (lon: number, lat: number, properties: GeoJSON.GeoJsonProperties): GeoJSON.Feature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties,
});

const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features,
});

const radius = ['interpolate', ['linear'], ['zoom'], 11, 4, 15, 8] as const;
const font = ['Noto Sans Bold'];
/** Prix du carburant dès que toute une ville tient à l'écran. */
const PRIX_MIN_ZOOM = 10.5;
/** Signalements : un point pour toute la ville, l'icône dès qu'un quartier tient à l'écran. */
const SIGNAL_MIN_ZOOM = 12.5;

/**
 * Pastille des maquettes au zoom de rue : image + valeur, dessinée par la carte (pas par React).
 * Toujours affichée, même sur un nom de rue, comme les vues qu'elle remplace ; quand deux
 * pastilles se chevauchent, `sort` met la plus intéressante au-dessus (la plus grande valeur).
 * `degage` : de loin, elles se gêneraient. La plus intéressante gagne, les autres restent des ronds.
 */
function PinLayer({ id, c, textColor, minzoom = PIN_MIN_ZOOM, degage }: { id: string; c: Couleurs; textColor?: unknown[]; minzoom?: number; degage?: boolean }) {
  return (
    <Layer
      id={`${id}-pin`}
      type="symbol"
      minzoom={minzoom}
      layout={{
        'icon-image': ['get', 'pin'] as never,
        'icon-allow-overlap': !degage,
        'text-allow-overlap': !degage,
        // Sans chevauchement, la carte place d'abord la plus petite clé : l'ordre s'inverse.
        'symbol-sort-key': (degage ? ['-', ['get', 'sort']] : ['get', 'sort']) as never,
        'text-field': ['get', 'pinLabel'] as never,
        'text-font': font,
        'text-size': 15,
        'text-anchor': 'left',
        'text-offset': TEXT_OFFSET as never,
      }}
      paint={{ 'text-color': (textColor ?? ['case', ['get', 'muted'], c.texte.secondaire, c.texte.principal]) as never }}
    />
  );
}

export function FuelLayer({
  stations,
  fuel,
  mode,
  plein,
  moins,
  now,
  c,
  onPress,
}: {
  stations: FuelStation[];
  /** Carburant affiché : celui choisi sur la carte, sinon celui de la fiche voiture. */
  fuel: string;
  mode: Mode;
  /** Plein habituel (L), pour le mode « Le plein ». */
  plein: number;
  /** La station la moins chère (moinsChere) : en vert, avec « Le moins cher » écrit au-dessus. */
  moins: string | null;
  now: number;
  c: Couleurs;
  onPress: Press;
}) {
  const data = useMemo(
    () =>
      collection(
        stations.map((s) => {
          const prix = s.prices[fuel];
          // Fermée : « Fermée » à la place du prix, en gris, dans la pastille large (maquette prix-carte V3).
          const ferme = prix !== undefined && s.open === false;
          const pinLabel = prix === undefined ? '' : ferme ? 'Fermée' : etiquette(prix, mode, plein);
          const vert = s.id === moins;
          return point(s.lon, s.lat, {
            id: s.id,
            pin: fuelPin(pinLabel, ferme ? 'plein' : mode, vert),
            pinLabel,
            // Ne vend pas ce carburant, ou en rupture : grisée, sans prix. Prix de plus de 7 jours ou fermée : en gris.
            tone: vert ? 'moins' : !pinLabel || ferme || ancien(datePrix(s, fuel), now) ? 'gris' : '',
            moins: vert,
            // La moins chère au-dessus quand les pastilles se chevauchent, puis par prix croissant, les fermées dessous.
            sort: vert ? 1000 : prix === undefined ? -99 : ferme ? -98 : -prix,
          });
        }),
      ),
    [stations, fuel, mode, plein, moins, now],
  );
  return (
    <GeoJSONSource id="fuel" data={data} onPress={onPress}>
      {/* Rond sous chaque pastille : c'est lui qu'on voit quand le prix n'a pas la place de s'afficher. */}
      <Layer
        id="fuel-dot"
        type="circle"
        paint={{
          'circle-radius': radius as never,
          'circle-color': ['case', ['get', 'moins'], c.moinsCher.base, c.carburant.base] as never,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        }}
      />
      <PinLayer
        id="fuel"
        minzoom={PRIX_MIN_ZOOM}
        degage
        c={c}
        textColor={['match', ['get', 'tone'], 'moins', c.moinsCher.texte, 'gris', c.texte.secondaire, c.texte.principal]}
      />
      {/* « Le moins cher » écrit, pas seulement la couleur (maquette : lisible en daltonien). */}
      <Layer
        id="fuel-moins"
        type="symbol"
        filter={['get', 'moins'] as never}
        minzoom={PIN_MIN_ZOOM}
        layout={{
          'text-field': 'Le moins cher',
          'text-font': font,
          'text-size': 13,
          'text-anchor': 'bottom',
          'text-offset': [0, -1.45],
          'text-allow-overlap': true,
          'icon-allow-overlap': true,
        }}
        paint={{ 'text-color': c.moinsCher.base, 'text-halo-color': c.fond.surface, 'text-halo-width': 2 }}
      />
    </GeoJSONSource>
  );
}

/** Au-delà, l'état publié par l'opérateur n'est plus affiché comme sûr (« ≈ », en gris). */
const STALE_STATUS_MS = 60 * 60_000;

export function ChargeLayer({
  stations,
  ports,
  now,
  c,
  onPress,
}: {
  stations: ChargeStation[];
  /** Prises de la voiture choisie : les bornes sans prise pour elle sont grisées. */
  ports?: readonly string[] | null;
  now: number;
  c: Couleurs;
  onPress: Press;
}) {
  const data = useMemo(
    () =>
      collection(
        stations.map((s) => {
          // L'API garde un état jusqu'à 24 h : « 3/4 » relevé ce matin ne dit pas ce qui est libre ce soir.
          const stale = s.available !== null && (!s.observedAt || now - Date.parse(s.observedAt) > STALE_STATUS_MS);
          // Tous les points hors service : « HS », pas « 0/2 » qui se lirait comme une station pleine.
          const broken = allOutOfOrder(s);
          // Réservée aux clients, ou sans prise pour la voiture : grisée comme une borne sans état,
          // le conducteur ne peut pas y recharger.
          const off = s.reserved || !fitsCar(s.sockets, ports);
          // Moteur de confiance (#161) : badge, et points libres selon Zelo quand le terrain contredit l'opérateur.
          const trust = badge(s.trust, now);
          const available = freeShown(s.available, s.trust, trust);
          const label = available === null ? '' : `${stale ? '≈' : ''}${broken ? 'HS' : `${available}/${s.total}`}`;
          return point(s.lon, s.lat, {
            id: s.id,
            state: off || available === null || stale ? 'unknown' : available > 0 ? 'free' : 'busy',
            label,
            pin: chargePin(label, !off && !stale && (available ?? 0) > 0),
            pinLabel: label,
            badge: off || !trust ? '' : `badge-${trust}`,
            muted: off || available === 0 || stale,
            // Au-dessus : la plus libre, puis sans état publié, les pleines en dessous, les incompatibles tout en bas.
            sort: off ? -300 : available === null ? 0 : available > 0 ? available : broken ? -200 : -100,
          });
        }),
      ),
    [stations, ports, now],
  );
  return (
    <GeoJSONSource id="charge" data={data} onPress={onPress}>
      <Layer
        id="charge-dot"
        type="circle"
        maxzoom={PIN_MIN_ZOOM}
        paint={{
          'circle-radius': radius as never,
          'circle-color': ['match', ['get', 'state'], 'free', c.recharge.base, 'busy', c.alerte.base, c.indisponible],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        }}
      />
      <Layer
        id="charge-count"
        type="symbol"
        minzoom={13.5}
        maxzoom={PIN_MIN_ZOOM}
        layout={{ 'text-field': ['get', 'label'], 'text-font': font, 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top' }}
        paint={{ 'text-color': c.recharge.texte, 'text-halo-color': c.fond.surface, 'text-halo-width': 1.5 }}
      />
      <PinLayer id="charge" c={c} />
      <Layer
        id="charge-badge"
        type="symbol"
        minzoom={PIN_MIN_ZOOM}
        filter={['!=', ['get', 'badge'], ''] as never}
        layout={{
          'icon-image': ['get', 'badge'] as never,
          'icon-offset': BADGE_OFFSET as never,
          'icon-allow-overlap': true,
          'symbol-sort-key': ['get', 'sort'] as never,
        }}
      />
    </GeoJSONSource>
  );
}

/** `hauteur` : celle de « Mon véhicule » ; un parking où il ne passe pas le dit sous son repère. */
export function ParkingLayer({ parkings, hauteur, c, onPress }: { parkings: Parking[]; hauteur: number | null; c: Couleurs; onPress: Press }) {
  const data = useMemo(
    () =>
      collection(
        parkings.map((p) => {
          const bas = hauteur !== null && p.maxHeight !== null && passeSous({ hauteur }, p.maxHeight) === false;
          return point(p.lon, p.lat, {
            id: p.id,
            label: bas ? `Trop bas · ${formatMetres(p.maxHeight!)}` : p.capacity === null ? '' : `${p.capacity} pl.`,
            bas,
            pin: 'pin-parking',
            pinLabel: '',
            muted: false,
            // Le plus grand parking au-dessus quand les pastilles se chevauchent.
            sort: p.capacity ?? 0,
          });
        }),
      ),
    [parkings, hauteur],
  );
  return (
    <GeoJSONSource id="parkings" data={data} onPress={onPress}>
      <Layer
        id="parking-dot"
        type="circle"
        maxzoom={PIN_MIN_ZOOM}
        paint={{
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 5, 15, 10] as never,
          'circle-color': c.stationnement.base,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        }}
      />
      <Layer
        id="parking-letter"
        type="symbol"
        minzoom={12.5}
        maxzoom={PIN_MIN_ZOOM}
        layout={{ 'text-field': 'P', 'text-font': font, 'text-size': 11, 'text-allow-overlap': true }}
        paint={{ 'text-color': '#FFFFFF' }}
      />
      <Layer
        id="parking-capacity"
        type="symbol"
        minzoom={PIN_MIN_ZOOM}
        layout={{ 'text-field': ['get', 'label'], 'text-font': font, 'text-size': 12, 'text-offset': [0, 1.7], 'text-anchor': 'top' }}
        paint={{ 'text-color': ['case', ['get', 'bas'], c.alerte.base, c.stationnement.texte] as never, 'text-halo-color': c.fond.surface, 'text-halo-width': 1.5 }}
      />
      <PinLayer id="parking" c={c} />
    </GeoJSONSource>
  );
}

/** pause : hors ligne, les signalements ne sont plus à jour ; ils passent en pâle (maquette etats.html). */
export function ReportLayer({ reports, pause = false, onPress }: { reports: Report[]; pause?: boolean; onPress: Press }) {
  const data = useMemo(
    () =>
      collection(
        // Une zone de danger n'a pas de repère : seulement une section sur le tracé (ADR 0027).
        reports.filter((r) => r.kind !== 'zone_danger').map((r) =>
          point(r.lon, r.lat, {
            id: r.id,
            color: REPORT_META[r.kind]?.couleur ?? '#5F5B54',
            pin: reportPin(r.kind),
            sort: r.confirmations,
            // Plus un signalement est confirmé, plus son halo est large (plafonné).
            halo: 16 + 2 * Math.min(r.confirmations, 5),
          }),
        ),
      ),
    [reports],
  );
  return (
    <GeoJSONSource id="reports" data={data} onPress={onPress}>
      <Layer
        id="report-halo"
        type="circle"
        paint={{ 'circle-radius': ['step', ['zoom'], ['get', 'halo'], SIGNAL_MIN_ZOOM, ['+', ['get', 'halo'], 6]] as never, 'circle-color': ['get', 'color'], 'circle-opacity': pause ? 0.08 : 0.2 }}
      />
      <Layer
        id="report-dot"
        type="circle"
        maxzoom={SIGNAL_MIN_ZOOM}
        paint={{ 'circle-radius': 7, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2.5, 'circle-opacity': pause ? 0.45 : 1, 'circle-stroke-opacity': pause ? 0.45 : 1 }}
      />
      <Layer
        id="report-pin"
        type="symbol"
        minzoom={SIGNAL_MIN_ZOOM}
        layout={{ 'icon-image': ['get', 'pin'] as never, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['get', 'sort'] as never }}
        paint={{ 'icon-opacity': pause ? 0.45 : 1 }}
      />
    </GeoJSONSource>
  );
}
