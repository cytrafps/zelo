/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lieuTrouve, melange, type Lieu, type Trouve } from './recherche.ts';

const reims = { lat: 49.2583, lon: 4.0317 };
const lieu = (id: string, name: string, x: Partial<Lieu> = {}): Lieu => ({
  id, name, category: 'boulangerie', kind: 'Boulangerie', cuisine: '', address: '', city: '', ...reims, ...x,
});
const adresse = (name: string, score: number, x: Partial<Trouve> = {}): Trouve => ({ id: name, label: name, name, detail: '', score, ...reims, ...x });
const noms = (l: Trouve[]) => l.map((x) => x.name);

// Scores et positions relevés le 23 décembre 2026.
test('« boulangerie » : les commerces du quartier, pas un hameau à 300 km', () => {
  const hameau = adresse('Boulangerie', 0.86, { lat: 47.545, lon: 0.549 });
  assert.deepEqual(noms(melange([hameau], [lieu('1', 'Boulangerie des Halles')], reims, 5)), ['Boulangerie des Halles', 'Boulangerie']);
});

test('une commune ou une adresse bien tapée passe avant les commerces', () => {
  const lyon = adresse('Lyon', 0.88, { lat: 45.758, lon: 4.835, municipality: true });
  assert.equal(melange([lyon], [lieu('1', 'Le Petit Lyon')], reims, 5)[0].name, 'Lyon');
  assert.equal(melange([adresse('Rue de Vesle', 0.98)], [lieu('1', 'Tabac de Vesle')], reims, 5)[0].name, 'Rue de Vesle');
});

test('la gare de l’IGN et celle d’OpenStreetMap ne font qu’une ; deux McDonald’s restent deux', () => {
  const ign = adresse('Gare de Reims', 0.86, { lat: 49.2591, lon: 4.0245 });
  const osm = lieu('1', 'Reims', { category: 'gare', kind: 'Gare', lat: 49.2595, lon: 4.024 });
  assert.deepEqual(noms(melange([ign], [osm], reims, 5)), ['Gare de Reims']);
  assert.equal(melange([], [lieu('1', 'McDonald’s'), lieu('2', 'McDonald’s', { lat: 49.259 })], reims, 5).length, 2);
});

test('sans position, l’ordre reçu est gardé', () => {
  assert.deepEqual(noms(melange([adresse('Loin', 0.5, { lat: 43 }), adresse('Près', 0.9)], [], null, 1)), ['Loin']);
});

test('un lieu se décrit avec ce qu’OpenStreetMap connaît', () => {
  const villa = lieuTrouve(lieu('node/1', 'La Villa', { kind: 'Restaurant', cuisine: 'italien', address: '30 Rue de Mars', city: '51100 Reims' }));
  assert.deepEqual([villa.id, villa.label, villa.detail], ['osm:node/1', 'La Villa, Reims', 'Restaurant, italien · 30 Rue de Mars']);
  assert.equal(lieuTrouve(lieu('2', 'Fournil', { city: '51000' })).detail, 'Boulangerie');
  assert.equal(lieuTrouve(lieu('3', 'Fournil', { city: '51100 Reims' })).detail, 'Boulangerie · Reims');
});
