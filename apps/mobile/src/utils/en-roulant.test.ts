/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ARRET_MS, enRoulant, kmhDe, roule } from './en-roulant.ts';

test('au-dessus de 10 km/h, plus de clavier', () => {
  assert.equal(enRoulant(false, 10.5, 0), true);
  assert.equal(enRoulant(false, 10, 0), false, '10 pile : pas encore');
});

test('entre 5 et 10 km/h, rien ne clignote', () => {
  assert.equal(enRoulant(true, 7, 0), true);
  assert.equal(enRoulant(false, 7, 0), false);
});

test('sous 5 km/h, ou à l’arrêt sans nouvelle position, le clavier revient', () => {
  assert.equal(enRoulant(true, 4.9, 0), false);
  assert.equal(enRoulant(true, 50, ARRET_MS), false);
  assert.equal(enRoulant(true, 50, ARRET_MS - 1), true);
});

test('vitesse inconnue : l’état ne change pas', () => {
  assert.equal(enRoulant(true, null, 0), true);
  assert.equal(enRoulant(false, null, 0), false);
  assert.equal(kmhDe(-1), null);
  assert.equal(kmhDe(null), null);
  assert.equal(kmhDe(5), 18);
});

test('en voiture : vitesse connue, au-dessus de 10 km/h, et position précise', () => {
  assert.equal(roule(48, 8), true);
  assert.equal(roule(5, 8), false, 'à pied');
  assert.equal(roule(48, 120), false, 'position Wi-Fi ou antenne');
  assert.equal(roule(null, 8), false);
  assert.equal(roule(48, null), false);
});
