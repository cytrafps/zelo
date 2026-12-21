import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec';
import { TransformRequestManager, type LayerSpecification, type StyleSpecification } from '@maplibre/maplibre-react-native';
import Constants from 'expo-constants';

// Fond de carte des maquettes (01 · Accueil) : sol chaud, bâtiments en volume, parcs verts,
// routes blanches, peu de libellés. Tuiles OpenMapTiles d'OpenFreeMap, sans clé ;
// à remplacer par nos PMTiles auto-hébergées sans toucher aux couches.

const SOURCE = 'omt';
const TUILES = 'https://tiles.openfreemap.org';

// OpenFreeMap demande que chaque app s'identifie par un User-Agent à elle : c'est une condition de ses téléchargements
// hors ligne (conditions du 24/11/2026 : 3 000 tuiles et 50 Mo au plus par zone, 4 requêtes en parallèle).
TransformRequestManager.addHeader({
  id: 'zelo-user-agent',
  name: 'User-Agent',
  value: `Zelo/${Constants.expoConfig?.version ?? '0'} (+https://github.com/cytrafps/zelo)`,
  match: /^https:\/\/tiles\.openfreemap\.org\//,
});
const FONT = ['Noto Sans Regular'];
const FONT_BOLD = ['Noto Sans Bold'];

type Palette = {
  sol: string;
  parc: string;
  eau: string;
  route: string;
  routeBord: string;
  /** Autoroutes et voies rapides : un ton à part, pour lire la carte de loin. */
  autoroute: string;
  autorouteBord: string;
  chemin: string;
  batiment: string;
  batimentHaut: string;
  libelle: string;
  libelleHalo: string;
  libelleDiscret: string;
};

const CLAIR: Palette = {
  sol: '#ECE9E3',
  parc: '#D3E7C6',
  eau: '#AFCDEB',
  route: '#FFFFFF',
  routeBord: '#E2DDD4',
  autoroute: '#D3DBE7',
  autorouteBord: '#B9C3D2',
  chemin: '#E6E1D8',
  batiment: '#E4E0D8',
  batimentHaut: '#F1EEE9',
  libelle: '#1C1B19',
  libelleHalo: '#FFFFFF',
  libelleDiscret: '#5F5B54',
};

const SOMBRE: Palette = {
  sol: '#121110',
  parc: '#16261B',
  eau: '#14273A',
  route: '#34322F',
  routeBord: '#1C1B19',
  autoroute: '#454E5C',
  autorouteBord: '#262B33',
  chemin: '#25231F',
  batiment: '#3A3733',
  batimentHaut: '#504B45',
  libelle: '#F2F0EC',
  libelleHalo: '#121110',
  libelleDiscret: '#BDB8AE',
};

const is = (key: string, ...values: string[]): ExpressionSpecification => ['match', ['get', key], values, true, false];
const notTunnel: ExpressionSpecification = ['!=', ['get', 'brunnel'], 'tunnel'];
const byZoom = (...stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];

/** Première couche de noms : le tracé se glisse dessous, pour que les villes et les rues restent lisibles. */
export const PREMIERS_NOMS = 'noms-rues';

export function mapStyle(dark: boolean): StyleSpecification {
  const p = dark ? SOMBRE : CLAIR;

    // Largeurs par paires zoom/largeur ; le bord dépasse de 1,5 px.
  const road = (id: string, classes: string[], stops: number[], minzoom = 0, couleur = p.route, bord = p.routeBord): LayerSpecification[] => [
    {
      id: `${id}-bord`,
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom,
      filter: ['all', notTunnel, is('class', ...classes)],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': bord, 'line-width': byZoom(...stops.map((v, i) => (i % 2 ? v + 1.5 : v))) },
    },
    {
      id,
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom,
      filter: ['all', notTunnel, is('class', ...classes)],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': couleur, 'line-width': byZoom(...stops) },
    },
  ];

  return {
    version: 8,
    name: dark ? 'Zelo sombre' : 'Zelo clair',
    glyphs: `${TUILES}/fonts/{fontstack}/{range}.pbf`,
    sources: { [SOURCE]: { type: 'vector', url: `${TUILES}/planet` } },
    light: { anchor: 'viewport', color: '#FFFFFF', intensity: dark ? 0.3 : 0.55, position: [1.4, 210, 35] },
    layers: [
      { id: 'sol', type: 'background', paint: { 'background-color': p.sol } },
      {
        id: 'parcs',
        type: 'fill',
        source: SOURCE,
        'source-layer': 'park',
        paint: { 'fill-color': p.parc },
      },
      {
        id: 'verdure',
        type: 'fill',
        source: SOURCE,
        'source-layer': 'landcover',
        filter: is('class', 'grass', 'wood'),
        paint: { 'fill-color': p.parc, 'fill-opacity': 0.8 },
      },
      {
        id: 'eau',
        type: 'fill',
        source: SOURCE,
        'source-layer': 'water',
        filter: notTunnel,
        paint: { 'fill-color': p.eau },
      },
      {
        id: 'cours-eau',
        type: 'line',
        source: SOURCE,
        'source-layer': 'waterway',
        filter: notTunnel,
        paint: { 'line-color': p.eau, 'line-width': byZoom(10, 1, 18, 8) },
      },
      {
        id: 'chemins',
        type: 'line',
        source: SOURCE,
        'source-layer': 'transportation',
        minzoom: 15,
        filter: ['all', notTunnel, is('class', 'path', 'track')],
        paint: { 'line-color': p.chemin, 'line-width': byZoom(15, 1, 19, 4) },
      },
      ...road('rues', ['minor', 'service'], [12, 0.5, 15, 4, 19, 20], 12),
      ...road('routes', ['secondary', 'tertiary'], [9, 1, 15, 8, 19, 32]),
      ...road('axes', ['primary'], [7, 1, 15, 11, 19, 40]),
      ...road('autoroutes', ['motorway', 'trunk'], [7, 1, 15, 11, 19, 40], 0, p.autoroute, p.autorouteBord),
      {
        id: 'batiments',
        type: 'fill-extrusion',
        source: SOURCE,
        'source-layer': 'building',
        minzoom: 13,
        filter: ['!', ['has', 'hide_3d']],
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, p.batiment, 40, p.batimentHaut],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_height'], 6]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.92,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      {
        id: PREMIERS_NOMS,
        type: 'symbol',
        source: SOURCE,
        'source-layer': 'transportation_name',
        minzoom: 15,
        filter: ['any', is('class', 'primary', 'secondary', 'tertiary'), ['all', is('class', 'minor'), ['>=', ['zoom'], 17]]],
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'],
          'text-font': FONT,
          'text-size': 11,
          'symbol-spacing': 400,
        },
        paint: { 'text-color': p.libelleDiscret, 'text-halo-color': p.libelleHalo, 'text-halo-width': 1.5 },
      },
      {
        id: 'lieux-reperes',
        type: 'symbol',
        source: SOURCE,
        'source-layer': 'poi',
        minzoom: 14,
        // Seulement les grands repères (cathédrale, gare, musées) : la carte reste lisible.
        filter: ['all', ['<=', ['get', 'rank'], 3], is('class', 'place_of_worship', 'railway', 'museum', 'town_hall', 'stadium')],
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT_BOLD, 'text-size': 12, 'text-max-width': 8 },
        paint: { 'text-color': p.libelle, 'text-halo-color': p.libelleHalo, 'text-halo-width': 1.5 },
      },
      {
        id: 'villes',
        type: 'symbol',
        source: SOURCE,
        'source-layer': 'place',
        maxzoom: 13,
        filter: is('class', 'city', 'town', 'village'),
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT_BOLD, 'text-size': ['match', ['get', 'class'], 'city', 15, 12] },
        paint: { 'text-color': p.libelle, 'text-halo-color': p.libelleHalo, 'text-halo-width': 1.5 },
      },
    ],
  };
}
