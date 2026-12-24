import type { ExpressionSpecification, LayerSpecification, LineLayerSpecification, StyleSpecification } from '@maplibre/maplibre-gl-style-spec';

const TUILES = 'https://tiles.openfreemap.org';

/** Les gris de la carte de l'app (apps/mobile/src/screens/map/map-style.ts), à plat : ici, on cherche une rue. */
const TONS = {
  jour: {
    sol: '#E4E8EE',
    bati: '#EEF1F6',
    vert: '#C4D6C6',
    eau: '#A6C5E6',
    rue: '#FFFFFF',
    bord: '#C0C7D1',
    vite: '#F7F2E3',
    nom: '#39404C',
    halo: '#EDF0F4',
    pays: '#98A2B1',
  },
  nuit: {
    sol: '#14171C',
    bati: '#20242C',
    vert: '#121A19',
    eau: '#0C1622',
    rue: '#2B3039',
    bord: '#0D0F13',
    vite: '#36445A',
    nom: '#AEB6C2',
    halo: '#0D0F13',
    pays: '#4A5362',
  },
};

const VITES = ['motorway', 'trunk'];
const GRANDES = ['primary', 'secondary'];
const PETITES = ['tertiary', 'minor'];
const largeur = (...stops: [zoom: number, px: number][]): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()] as unknown as ExpressionSpecification;

export function carteStyle(nuit: boolean): StyleSpecification {
  const t = TONS[nuit ? 'nuit' : 'jour'];
  const rues = (
    id: string,
    classes: string[],
    minzoom: number,
    px: ExpressionSpecification,
    bord: ExpressionSpecification | null,
    couleur: string,
  ): LayerSpecification[] => {
    const base: Omit<LineLayerSpecification, 'id'> = {
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom,
      filter: ['in', ['get', 'class'], ['literal', classes]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    };
    const trait: LayerSpecification = { ...base, id, paint: { 'line-color': couleur, 'line-width': px } };
    return bord ? [{ ...base, id: `${id}-bord`, paint: { 'line-color': t.bord, 'line-width': bord } }, trait] : [trait];
  };
  const noms = (id: string, classes: string[], minzoom: number, taille: number, maxzoom = 24): LayerSpecification => ({
    id,
    type: 'symbol',
    source: 'omt',
    'source-layer': 'place',
    minzoom,
    maxzoom,
    filter: ['in', ['get', 'class'], ['literal', classes]],
    layout: {
      'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']],
      'text-font': ['Noto Sans Bold'],
      'text-size': taille,
      'text-padding': 6,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { 'text-color': t.nom, 'text-halo-color': t.halo, 'text-halo-width': 1.6 },
  });
  return {
    version: 8,
    glyphs: `${TUILES}/fonts/{fontstack}/{range}.pbf`,
    sources: {
      omt: { type: 'vector', url: `${TUILES}/planet` },
      zones: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: [
      { id: 'sol', type: 'background', paint: { 'background-color': t.sol } },
      {
        id: 'verdure',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        minzoom: 8,
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]],
        paint: { 'fill-color': t.vert, 'fill-opacity': 0.55 },
      },
      { id: 'parcs', type: 'fill', source: 'omt', 'source-layer': 'park', minzoom: 10, paint: { 'fill-color': t.vert, 'fill-opacity': 0.5 } },
      { id: 'eau', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': t.eau } },
      {
        id: 'cours-eau',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        minzoom: 9,
        paint: { 'line-color': t.eau, 'line-width': largeur([9, 0.6], [16, 6]) },
      },
      { id: 'batiments', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': t.bati } },
      {
        id: 'pays',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': t.pays, 'line-width': 1.2 },
      },
      ...rues('petites', PETITES, 12, largeur([12, 0.8], [15, 5], [18, 20]), largeur([12, 1.4], [15, 7], [18, 23]), t.rue),
      ...rues('grandes', GRANDES, 8, largeur([8, 0.7], [12, 2.5], [15, 8], [18, 26]), largeur([8, 1.2], [12, 3.8], [15, 10], [18, 29]), t.rue),
      ...rues('vites', VITES, 5, largeur([5, 1.3], [9, 2.8], [13, 5.5], [18, 30]), largeur([5, 2.1], [9, 4.2], [13, 7.5], [18, 33]), t.vite),
      { id: 'zones-fond', type: 'fill', source: 'zones', paint: { 'fill-color': '#D9341C', 'fill-opacity': 0.18 } },
      { id: 'zones-trait', type: 'line', source: 'zones', paint: { 'line-color': '#D9341C', 'line-width': 2.5 } },
      {
        id: 'noms-rues',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'transportation_name',
        minzoom: 13,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12.5 },
        paint: { 'text-color': t.nom, 'text-halo-color': t.halo, 'text-halo-width': 1.4 },
      },
      noms('villages', ['village', 'suburb'], 11, 12.5),
      noms('bourgs', ['town'], 8, 13),
      noms('villes', ['city'], 4, 14),
    ],
  };
}
