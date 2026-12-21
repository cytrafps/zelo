/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { exces, kmh, limiteA } from './vitesse.ts';

const limites = [
  { at: 0, kmh: 50 },
  { at: 400, kmh: 0 },
  { at: 900, kmh: 80 },
];

test('limitation le long du tracé, rien quand elle est inconnue', () => {
  assert.equal(limiteA(limites, 0), 50);
  assert.equal(limiteA(limites, 399), 50);
  assert.equal(limiteA(limites, 500), null);
  assert.equal(limiteA(limites, 5000), 80);
  assert.equal(limiteA(undefined, 100), null);
  assert.equal(limiteA([], 100), null);
});

test('vitesse du GPS', () => {
  assert.equal(kmh(13.9), 50);
  assert.equal(kmh(0.5), 0, "à l'arrêt : 0, le compteur reste");
  assert.equal(kmh(-1), null, 'inconnue (Android)');
  assert.equal(kmh(null), null);
});

test('un seul son par dépassement', () => {
  let arme = true;
  const pas = (v: number | null, l: number | null) => {
    const r = exces(arme, v, l);
    arme = r.arme;
    return r.sonner;
  };
  assert.equal(pas(48, 50), false);
  assert.equal(pas(51, 50), true, 'premier passage au-dessus');
  assert.equal(pas(58, 50), false, 'pas de répétition');
  assert.equal(pas(55, null), false, 'limite inconnue : rien');
  assert.equal(pas(56, 50), false, 'toujours au-dessus');
  assert.equal(pas(50, 50), false, 'à la limite : réarmé');
  assert.equal(pas(52, 50), true, 'nouveau dépassement');
});
