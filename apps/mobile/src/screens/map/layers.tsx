import { GeoJSONSource, Layer, type GeoJSONSourceProps } from '@maplibre/maplibre-react-native';
import { useMemo } from 'react';

import type { ChargeStation, FuelStation, Parking, Report } from '@/api/zelo';
import { REPORT_META, type Couleurs } from '@/theme';
import { allOutOfOrder, fitsCar } from '@/utils/charge';
import { badge, freeShown } from '@/utils/trust';
import { pickFuel } from '@/utils/format';
import { formatMetres, passeSous } from '@/utils/vehicules';

import { BADGE_OFFSET, chargePin, fuelPin, PIN_MIN_ZOOM, TEXT_OFFSET } from './pins';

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

/** Prix affiché sous le point : le carburant de la voiture, ou le plus courant sans fiche voiture. */
function headlinePrice(prices: Record<string, number>, mine?: string | null) {
  const fuel = pickFuel(prices, mine);
  return fuel ? `${fuel} ${prices[fuel].toFixed(3).replace('.', ',')}` : '';
}

const radius = ['interpolate', ['linear'], ['zoom'], 11, 4, 15, 8] as const;
const font = ['Noto Sans Bold'];

/** Prix de la pastille : 2 décimales suffisent à comparer d'un coup d'œil. */
function pinPrice(prices: Record<string, number>, mine?: string | null) {
  const fuel = pickFuel(prices, mine);
  return fuel ? prices[fuel].toFixed(2).replace('.', ',') : '';
}

/**
 * Pastille des maquettes au zoom de rue : image + valeur, dessinée par la carte (pas par React).
 * Toujours affichée, même sur un nom de rue, comme les vues qu'elle remplace ; quand deux
 * pastilles se chevauchent, `sort` met la plus intéressante au-dessus (la plus grande valeur).
 */
function PinLayer({ id, c }: { id: string; c: Couleurs }) {
  return (
    <Layer
      id={`${id}-pin`}
      type="symbol"
      minzoom={PIN_MIN_ZOOM}
      layout={{
        'icon-image': ['get', 'pin'] as never,
        'icon-allow-overlap': true,
        'text-allow-overlap': true,
        'symbol-sort-key': ['get', 'sort'] as never,
        'text-field': ['get', 'pinLabel'] as never,
        'text-font': font,
        'text-size': 15,
        'text-anchor': 'left',
        'text-offset': TEXT_OFFSET as never,
      }}
      paint={{ 'text-color': ['case', ['get', 'muted'], c.texte.secondaire, c.texte.principal] as never }}
    />
  );
}

export function FuelLayer({
  stations,
  fuel,
  c,
  onPress,
}: {
  stations: FuelStation[];
  /** Carburant de la fiche voiture ; null sans fiche. */
  fuel: string | null;
  c: Couleurs;
  onPress: Press;
}) {
  const data = useMemo(
    () =>
      collection(
        stations.map((s) => {
          const pinLabel = pinPrice(s.prices, fuel);
          return point(s.lon, s.lat, {
            id: s.id,
            label: headlinePrice(s.prices, fuel),
            pin: fuelPin(pinLabel),
            pinLabel,
            // Ne vend pas le carburant de la voiture, ou en rupture : grisée, sans prix.
            muted: !pinLabel,
            // La moins chère au-dessus quand les pastilles se chevauchent.
            sort: pinLabel ? -Number(pinLabel.replace(',', '.')) : -99,
          });
        }),
      ),
    [stations, fuel],
  );
  return (
    <GeoJSONSource id="fuel" data={data} onPress={onPress}>
      <Layer
        id="fuel-dot"
        type="circle"
        maxzoom={PIN_MIN_ZOOM}
        paint={{
          'circle-radius': radius as never,
          'circle-color': c.carburant.base,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        }}
      />
      <Layer
        id="fuel-price"
        type="symbol"
        minzoom={13.5}
        maxzoom={PIN_MIN_ZOOM}
        layout={{ 'text-field': ['get', 'label'], 'text-font': font, 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top' }}
        paint={{ 'text-color': c.carburant.texte, 'text-halo-color': c.fond.surface, 'text-halo-width': 1.5 }}
      />
      <PinLayer id="fuel" c={c} />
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

export function ReportLayer({ reports, onPress }: { reports: Report[]; onPress: Press }) {
  const data = useMemo(
    () =>
      collection(
        // Une zone de danger n'a pas de repère : seulement une section sur le tracé (ADR 0027).
        reports.filter((r) => r.kind !== 'zone_danger').map((r) =>
          point(r.lon, r.lat, {
            id: r.id,
            color: REPORT_META[r.kind]?.couleur ?? '#5F5B54',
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
        paint={{ 'circle-radius': ['get', 'halo'], 'circle-color': ['get', 'color'], 'circle-opacity': 0.2 }}
      />
      <Layer
        id="report-dot"
        type="circle"
        paint={{ 'circle-radius': 7, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2.5 }}
      />
    </GeoJSONSource>
  );
}
