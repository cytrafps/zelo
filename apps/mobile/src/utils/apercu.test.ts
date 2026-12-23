import assert from 'node:assert/strict';
import { test } from 'node:test';

import { autreRoute, difference, type Choix } from './apercu.ts';

// Reims → Bazancourt, relevé sur l'API le 21/12/2026.
const rapide: Choix = { duree: 1962, metres: 25_483, cout: 3.05 };
const courte: Choix = { duree: 2025, metres: 20_393, cout: 2.44 };
const lente: Choix = { duree: 2313, metres: 19_557, cout: 2.34 };
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

test("autreRoute : sur la plus rapide, celle qui économise pour une minute ; pas celle à 6 minutes", () => {
  assert.equal(autreRoute([rapide, courte, lente], 0), 1);
});

test('autreRoute : ailleurs, la plus rapide', () => {
  assert.equal(autreRoute([rapide, courte, lente], 1), 0);
  assert.equal(autreRoute([rapide, courte, lente], 2), 0);
});

test('autreRoute : rien si aucune ne vaut la peine', () => {
  assert.equal(autreRoute([rapide], 0), null);
  assert.equal(autreRoute([rapide, { ...rapide, duree: 2100 }], 0), null);
  assert.equal(autreRoute([rapide, { duree: 2000, metres: 20_000, cout: 9 }], 0), null, 'plus courte mais plus chère (péage)');
});

test('difference : temps, distance et coût, seulement ce qui change', () => {
  assert.equal(nbsp(difference(rapide, courte)), '1 min de plus, 5 km et 0,61 € de moins');
  assert.equal(nbsp(difference(courte, rapide)), '1 min de moins, 5 km et 0,61 € de plus');
  assert.equal(nbsp(difference({ ...rapide, cout: null }, courte)), '1 min de plus, 5 km de moins');
  assert.equal(nbsp(difference(rapide, rapide)), '');
});
