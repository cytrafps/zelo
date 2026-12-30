import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec';
import { TransformRequestManager, type LayerSpecification, type StyleSpecification } from '@maplibre/maplibre-react-native';
import Constants from 'expo-constants';

// Fond de carte de la maquette premium.html (V5) : les mêmes gris que les panneaux, une seule matière,
// et la lumière qui dessine les volumes. Routes blanches, peu de libellés. Tuiles OpenMapTiles d'OpenFreeMap, sans clé ;
// à remplacer par nos PMTiles auto-hébergées sans toucher aux couches.

const SOURCE = 'omt';
export const TUILES = 'https://tiles.openfreemap.org';

// OpenFreeMap demande que chaque app s'identifie par un User-Agent à elle : c'est une condition de ses téléchargements
// hors ligne (conditions du 24/11/2026 : 3 000 tuiles et 50 Mo au plus par zone, 4 requêtes en parallèle).
export const USER_AGENT = `Zelo/${Constants.expoConfig?.version ?? '0'} (+https://github.com/cytrafps/zelo)`;
TransformRequestManager.addHeader({
  id: 'zelo-user-agent',
  name: 'User-Agent',
  value: USER_AGENT,
  match: /^https:\/\/tiles\.openfreemap\.org\//,
});
const ATTRIBUTION = '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
// Hors ligne, seules ces deux polices sont gardées (services/api/internal/httpapi/carte.go).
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
  /** De loin et vus d'en haut, les bâtiments se fondent dans le sol : on lit les rues. */
  batimentLoin: string;
  batiment: string;
  batimentHaut: string;
  /** Ombre portée des bâtiments. */
  ombre: string;
  libelle: string;
  libelleHalo: string;
  libelleDiscret: string;
};

const CLAIR: Palette = {
  sol: '#D9DEE5',
  parc: '#C4D6C6',
  eau: '#A6C5E6',
  route: '#FFFFFF',
  routeBord: '#C0C7D1',
  autoroute: '#B4C1D6',
  autorouteBord: '#97A6BE',
  chemin: '#EAEDF2',
  batimentLoin: '#E1E5EB',
  batiment: '#E3E7ED',
  batimentHaut: '#EEF1F5',
  ombre: '#141C30',
  libelle: '#39404C',
  libelleHalo: '#EAEDF2',
  libelleDiscret: '#4C5563',
};

const SOMBRE: Palette = {
  sol: '#0B0D11',
  parc: '#121A19',
  eau: '#101D2E',
  route: '#2B3039',
  routeBord: '#14171C',
  autoroute: '#36445A',
  autorouteBord: '#1B2430',
  chemin: '#1A1E25',
  batimentLoin: '#1B1F26',
  batiment: '#2C323C',
  batimentHaut: '#465061',
  ombre: '#000000',
  libelle: '#D3D9E2',
  libelleHalo: '#0D0F13',
  libelleDiscret: '#AEB6C2',
};

const is = (key: string, ...values: string[]): ExpressionSpecification => ['match', ['get', key], values, true, false];
const notTunnel: ExpressionSpecification = ['!=', ['get', 'brunnel'], 'tunnel'];
const byZoom = (...stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];

/** Première couche de noms : le tracé se glisse dessous, pour que les villes et les rues restent lisibles. */
export const PREMIERS_NOMS = 'noms-rues';

/**
 * `version` : celle des tuiles d'une carte gardée hors ligne (ADR 0039). Sans elle, l'adresse vient du
 * serveur et change à chaque mise à jour du plan : hors ligne, elle ne mènerait plus aux tuiles gardées.
 */
export function mapStyle(dark: boolean, version: string | null = null): StyleSpecification {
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
    sources: {
      [SOURCE]: version
        ? { type: 'vector', tiles: [`${TUILES}/planet/${version}/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14, attribution: ATTRIBUTION }
        : { type: 'vector', url: `${TUILES}/planet` },
    },
    // Lumière du nord-ouest, la convention des cartes en relief ; elle reste en place quand la carte tourne.
    light: { anchor: 'map', color: '#FFFFFF', intensity: dark ? 0.35 : 0.4, position: [1.5, 315, 45] },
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
        // L'emprise décalée et assombrie : une ombre portée, sans calcul en plus.
        id: 'ombres',
        type: 'fill',
        source: SOURCE,
        'source-layer': 'building',
        minzoom: 15,
        filter: ['!', ['has', 'hide_3d']],
        paint: {
          'fill-color': p.ombre,
          'fill-antialias': false,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, dark ? 0.4 : 0.22],
          'fill-translate': ['interpolate', ['exponential', 2], ['zoom'], 15, ['literal', [2, 2]], 19, ['literal', [32, 32]]],
          'fill-translate-anchor': 'map',
        },
      },
      {
        id: 'batiments',
        type: 'fill-extrusion',
        source: SOURCE,
        'source-layer': 'building',
        minzoom: 13,
        filter: ['!', ['has', 'hide_3d']],
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14.5,
            p.batimentLoin,
            16,
            ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, p.batiment, 40, p.batimentHaut],
          ],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_height'], 6]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 1,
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
