import { GeoJSONSource, Layer, LayerAnnotation, useCurrentPosition, ViewAnnotation } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { Report } from '@/api/zelo';
import { useConduite } from '@/hooks/use-conduite';
import { police, REPORT_META, type Couleurs } from '@/theme';
import { sliceRoute, zonesDuTrajet } from '@/utils/dangers';
import type { Fix } from '@/utils/geo';
import { tollPrice } from '@/utils/peages';
import { PREMIERS_NOMS } from './map-style';
import { cumulative, formatDuration, pointAt, type Control, type Route, type TollStop } from '@/utils/route';

const line = (coords: [number, number][], props: Record<string, unknown>): GeoJSON.Feature => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates: coords },
  properties: props,
});

/** Contour puis trait, les autres routes d'abord : celle qui est choisie passe au-dessus. Largeurs par paires zoom/points. */
const TRAITS = [
  { id: 'autres-bord', choisi: 0, couleur: 'autreBord', largeur: [9, 5.5, 12, 7, 17, 20] },
  { id: 'autres-trait', choisi: 0, couleur: 'autre', largeur: [9, 3.5, 12, 5, 17, 16] },
  { id: 'trajet-bord', choisi: 1, couleur: 'bord', largeur: [9, 7, 12, 9.5, 17, 28] },
  { id: 'trajet-trait', choisi: 1, couleur: 'trait', largeur: [9, 4.6, 12, 6.8, 17, 22] },
] as const;

type Props = {
  routes: Route[];
  selected: number;
  walk: Route | null;
  c: Couleurs;
  /** En aperçu : durée totale (s) posée sur chaque itinéraire, la même que dans la liste ; touchable pour le choisir. */
  durations?: number[];
  onSelect?: (i: number) => void;
};

/** Itinéraires des maquettes 03/04 : le choisi en bleu par-dessus les alternatives, la marche en pointillés. */
export function RouteLayer({ routes, selected, walk, c, durations, onSelect }: Props) {
  const drive = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      // Le choisi en dernier : dessiné au-dessus.
      features: routes
        .map((r, i) => line(r.coordinates, { selected: i === selected ? 1 : 0, i }))
        .sort((a, b) => Number(a.properties?.selected) - Number(b.properties?.selected)),
    }),
    [routes, selected],
  );
  const foot = useMemo<GeoJSON.FeatureCollection>(
    () => ({ type: 'FeatureCollection', features: walk ? [line(walk.coordinates, {})] : [] }),
    [walk],
  );
  const labels = useMemo(
    // Durées réparties le long des tracés pour qu'elles ne se chevauchent pas.
    () => routes.map((r, i) => pointAt(r.coordinates, cumulative(r.coordinates), 0.35 + 0.15 * i)),
    [routes],
  );

  return (
    <>
      <GeoJSONSource id="trajet" data={drive} onPress={onSelect ? (e) => onSelect(Number(e.nativeEvent.features[0]?.properties?.i ?? 0)) : undefined}>
        {TRAITS.map(({ id, choisi, couleur, largeur }) => (
          <Layer
            key={id}
            id={id}
            type="line"
            beforeId={PREMIERS_NOMS}
            filter={['==', ['get', 'selected'], choisi] as never}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': c.trajet[couleur], 'line-width': ['interpolate', ['linear'], ['zoom'], ...largeur] as never }}
          />
        ))}
      </GeoJSONSource>
      <GeoJSONSource id="trajet-pied" data={foot}>
        <Layer
          id="trajet-pied-ligne"
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          beforeId={PREMIERS_NOMS}
          paint={{ 'line-color': c.trajet.trait, 'line-width': 5, 'line-dasharray': [0, 1.8] }}
        />
      </GeoJSONSource>
      {durations &&
        durations.map((d, i) => (
          <ViewAnnotation key={`duree-${i}`} id={`duree-${i}`} lngLat={labels[i]} anchor="bottom">
            <Pressable
              onPress={() => onSelect?.(i)}
              accessibilityRole="button"
              accessibilityLabel={`Itinéraire de ${formatDuration(d)}`}
              style={[styles.badge, { backgroundColor: i === selected ? c.action : c.fond.surface }]}
            >
              <Text style={[styles.time, { color: i === selected ? c.surAction : c.texte.principal }]}>{formatDuration(d)}</Text>
            </Pressable>
          </ViewAnnotation>
        ))}
    </>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  time: { fontFamily: police, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

/**
 * Feux, stops et cédez-le-passage du trajet, debout face à l'écran même carte inclinée. Ils ne
 * s'effacent pas devant les libellés : à un carrefour, le panneau compte plus que le nom de la rue.
 */
export function ControlLayer({ controls }: { controls: Control[] }) {
  const data = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: controls.map((k) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [k.lon, k.lat] },
        properties: { icon: `control-${k.kind}` },
      })),
    }),
    [controls],
  );
  return (
    <GeoJSONSource id="trajet-controles" data={data}>
      <Layer
        id="trajet-controles-icones"
        type="symbol"
        minzoom={13}
        layout={{
          'icon-image': ['get', 'icon'] as never,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.55, 16, 0.85, 18, 1] as never,
          'icon-anchor': 'bottom',
          'icon-pitch-alignment': 'viewport',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        }}
      />
    </GeoJSONSource>
  );
}

/** Péages du trajet : l'icône sur le tracé, et au-dessus ce qu'on y paiera quand c'est sûr. */
export function TollLayer({ stops, c }: { stops: readonly TollStop[]; c: Couleurs }) {
  const data = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: stops.map((t) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [t.lon, t.lat] }, properties: { prix: tollPrice(t) } })),
    }),
    [stops],
  );
  return (
    <GeoJSONSource id="trajet-peages" data={data}>
      <Layer id="trajet-peages-icones" type="symbol" layout={{ 'icon-image': 'peage', 'icon-allow-overlap': true, 'icon-ignore-placement': true }} />
      <Layer
        id="trajet-peages-prix"
        type="symbol"
        filter={['!=', ['get', 'prix'], ''] as never}
        layout={{
          // L'étiquette et son texte sont centrés 38 pt au-dessus du péage (l'image porte 2 pt d'ombre de plus en bas).
          'icon-image': 'peage-prix',
          'icon-offset': [0, -36],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'text-field': ['get', 'prix'] as never,
          'text-font': ['Noto Sans Bold'],
          'text-size': 15,
          'text-offset': [0, -38 / 15],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        }}
        paint={{ 'text-color': c.texte.principal }}
      />
    </GeoJSONSource>
  );
}

/** En dessous (m/s, ~5 km/h), le cap GPS ne veut rien dire : la voiture garde le dernier. */
const MOVING_MS = 1.5;

/**
 * Flèche de navigation en 3D, tournée selon le cap GPS ; sa position glisse d'un relevé à l'autre.
 * L'image est un rendu vu de derrière et d'au-dessus (scripts/nav-arrow), affiché face à l'écran :
 * la caméra du guidage étant derrière la voiture, le relief est juste. Avant de rouler, elle suit
 * le sens du tracé (initialCourse).
 */
export function DrivingPuck({ initialCourse, rejouee }: { initialCourse: number; rejouee?: Fix | null }) {
  const gps = useCurrentPosition();
  // Trajet rejoué (#362) : la flèche suit la position du guidage, pas celle du téléphone.
  const position = rejouee ? { coords: { longitude: rejouee.lon, latitude: rejouee.lat, heading: rejouee.heading, speed: rejouee.speed } } : gps;
  const [course, setCourse] = useState(initialCourse);
  const heading = position?.coords.heading;
  if (heading != null && heading >= 0 && (position?.coords.speed ?? 0) > MOVING_MS && heading !== course) {
    setCourse(heading);
  }
  if (!position) return null;
  return (
    <LayerAnnotation id="voiture-position" animated animationDuration={900} lngLat={[position.coords.longitude, position.coords.latitude]}>
      <Layer
        id="voiture-position-icone"
        type="symbol"
        layout={{
          'icon-image': 'puck-arrow',
          'icon-rotate': course,
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'viewport',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.85, 17, 1.25, 19, 1.4] as never,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        }}
      />
    </LayerAnnotation>
  );
}

/** Au-delà de cette imprécision (m), la position est « en recherche » : pastille grise, halo qui pulse. */
const SEARCH_ACCURACY_M = 50;
const PULSE_MS = 1600;

/**
 * Position hors guidage (maquette aperçu V14) : pastille blanche et bleue, faisceau tourné par la
 * boussole. En recherche GPS, pas de faisceau (direction inconnue) et un halo qui pulse. En voiture,
 * la même flèche que le guidage.
 */
export function HomePuck({ heading, color }: { heading: number | null; color: string }) {
  const { position, enVoiture } = useConduite();
  const accuracy = position?.coords.accuracy;
  const searching = !position || accuracy == null || accuracy > SEARCH_ACCURACY_M;
  const pulse = usePulse(searching && !enVoiture);
  if (!position) return null;
  if (enVoiture) return <DrivingPuck initialCourse={position.coords.heading ?? 0} />;
  return (
    <LayerAnnotation id="moi" animated animationDuration={600} lngLat={[position.coords.longitude, position.coords.latitude]}>
      <Layer
        id="moi-halo"
        type="circle"
        paint={{
          'circle-radius': searching ? 12 + 22 * pulse : 22,
          'circle-color': color,
          'circle-opacity': searching ? 0.32 * (1 - pulse) : 0.14,
          'circle-pitch-alignment': 'map',
        }}
      />
      {heading !== null && !searching && (
        <Layer
          id="moi-faisceau"
          type="symbol"
          layout={{
            'icon-image': 'puck-beam',
            'icon-rotate': heading,
            'icon-rotation-alignment': 'map',
            'icon-pitch-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          }}
        />
      )}
      <Layer
        id="moi-pastille"
        type="symbol"
        layout={{
          'icon-image': searching ? 'puck-me-search' : 'puck-me',
          'icon-pitch-alignment': 'viewport',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        }}
      />
    </LayerAnnotation>
  );
}

/** Phase 0 → 1 du halo, à 10 images/s, seulement tant que `on` (le GPS cherche). */
function usePulse(on: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) return;
    const start = Date.now();
    const id = setInterval(() => setT(((Date.now() - start) % PULSE_MS) / PULSE_MS), 100);
    return () => clearInterval(id);
  }, [on]);
  return on ? t : 0;
}

/** Un cadre rouge et blanc autour du tracé, qui reste bleu : le rouge plein est réservé aux bouchons. Largeurs par paires zoom/points. */
const CADRE_ZONE = [
  { id: 'zone-rouge', couleur: REPORT_META.zone_danger.couleur, largeur: [9, 13, 12, 18, 17, 48] },
  { id: 'zone-blanc', couleur: '#FFFFFF', largeur: [9, 9, 12, 12.5, 17, 34] },
] as const;

/** Zones de danger (ADR 0027) : la section, du début à la fin, et l'icône à l'entrée. Jamais un point. */
export function ZoneLayer({ route, reports }: { route: Route; reports: readonly Report[] }) {
  const data = useMemo<GeoJSON.FeatureCollection>(() => {
    const cum = cumulative(route.coordinates);
    return {
      type: 'FeatureCollection',
      features: zonesDuTrajet(route, cum, reports).flatMap((z) => {
        const section = sliceRoute(route.coordinates, cum, z.fromM, z.toM);
        // Départ déjà dans la zone : pas d'entrée à montrer.
        return z.fromM > 0 ? [line(section, {}), { type: 'Feature', geometry: { type: 'Point', coordinates: section[0] }, properties: {} }] : [line(section, {})];
      }),
    };
  }, [route, reports]);
  return (
    <GeoJSONSource id="zones-danger" data={data}>
      {CADRE_ZONE.map(({ id, couleur, largeur }) => (
        <Layer
          key={id}
          id={id}
          type="line"
          beforeId="trajet-bord"
          layout={{ 'line-cap': 'butt', 'line-join': 'round' }}
          paint={{ 'line-color': couleur, 'line-width': ['interpolate', ['linear'], ['zoom'], ...largeur] as never }}
        />
      ))}
      <Layer
        id="zone-entree"
        type="symbol"
        filter={['==', ['geometry-type'], 'Point'] as never}
        layout={{ 'icon-image': 'signal-zone_danger', 'icon-allow-overlap': true, 'icon-ignore-placement': true }}
      />
    </GeoJSONSource>
  );
}
