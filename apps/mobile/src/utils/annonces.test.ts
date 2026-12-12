/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { avancer, DEBUT, type Annonce, type RoadKind } from './annonces.ts';

// Rejoue une approche position par position ; renvoie les annonces faites et la visibilité à chaque pas.
function approche(restes: number[], route: RoadKind | ((r: number) => RoadKind)) {
  let e = DEBUT;
  const annonces: Annonce[] = [];
  const visibles: boolean[] = [];
  for (const r of restes) {
    const pas = avancer(e, r, typeof route === 'function' ? route(r) : route);
    e = pas.etat;
    if (pas.annonce) annonces.push(pas.annonce);
    visibles.push(pas.visible);
  }
  return { annonces, visibles };
}

// Une position tous les 10 m, de `de` à `a` mètres de l'événement.
const tous10 = (de: number, a: number) => Array.from({ length: (de - a) / 10 + 1 }, (_, i) => de - 10 * i);

test('autoroute : 1 km, 400 m, 100 m ; consigne à la première, son à la dernière', () => {
  const { annonces } = approche(tous10(1500, -50), 'autoroute');
  assert.deepEqual(annonces, [
    { seuil: 1000, consigne: true, son: false },
    { seuil: 400, consigne: false, son: false },
    { seuil: 100, consigne: false, son: true },
  ]);
});

test('hors agglomération 500 m puis 100 m, en agglomération 100 m puis 50 m', () => {
  assert.deepEqual(approche(tous10(800, -20), 'horsAgglo').annonces.map((a) => a.seuil), [500, 100]);
  assert.deepEqual(approche(tous10(300, -20), 'agglo').annonces.map((a) => [a.seuil, a.son]), [[100, false], [50, true]]);
});

test("affiché en permanence de la première annonce jusqu'au passage, puis plus jamais", () => {
  const restes = [150, 100, 70, 50, 20, 1, 0, -5, 3, 40];
  const { visibles, annonces } = approche(restes, 'agglo');
  assert.deepEqual(visibles, [false, true, true, true, true, true, false, false, false, false]);
  // Un point GPS qui recule après le passage ne relance rien.
  assert.equal(annonces.length, 2);
});

test('jamais une annonce de trop, même quand la distance oscille autour du seuil', () => {
  const { annonces } = approche([520, 499, 503, 498, 505, 490, 101, 99, 104, 98], 'horsAgglo');
  assert.deepEqual(annonces.map((a) => a.seuil), [500, 100]);
});

test('événement connu tard : une seule annonce, avec la consigne, au plus petit seuil franchi', () => {
  assert.deepEqual(approche([350, 300, 90, 10], 'autoroute').annonces, [
    { seuil: 400, consigne: true, son: false },
    { seuil: 100, consigne: false, son: true },
  ]);
  // Sous le dernier seuil dès le départ : consigne et son ensemble.
  assert.deepEqual(approche([30, 10], 'agglo').annonces, [{ seuil: 50, consigne: true, son: true }]);
});

test("en sortant de l'autoroute, ce qui a été dit n'est pas redit", () => {
  // Annonce à 1 km sur l'autoroute, puis la bretelle devient « hors agglomération » sous 600 m.
  const { annonces } = approche(tous10(1200, -10), (r) => (r > 600 ? 'autoroute' : 'horsAgglo'));
  assert.deepEqual(annonces.map((a) => [a.seuil, a.consigne, a.son]), [[1000, true, false], [500, false, false], [100, false, true]]);
});
