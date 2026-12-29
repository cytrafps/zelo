import assert from 'node:assert/strict';
import { test } from 'node:test';

import { basculer, choisir, consigneDite, voixInitiale } from './voix.ts';

test('voix : le réglage d’avant est repris', () => {
  assert.equal(voixInitiale(true).niveau, 'complete');
  assert.equal(voixInitiale(false).niveau, 'coupee');
});

test('voix : l’appui long coupe, puis rend le niveau d’avant', () => {
  const v = choisir(voixInitiale(true), 'alertes');
  const coupee = basculer(v);
  assert.equal(coupee.niveau, 'coupee');
  assert.equal(basculer(coupee).niveau, 'alertes');
  assert.equal(basculer(choisir(coupee, 'coupee')).niveau, 'alertes', '« Coupée » choisie deux fois');
  assert.equal(basculer(voixInitiale(false)).niveau, 'complete');
});

test('voix : « Réduite » ne garde que la dernière consigne', () => {
  const voice = [{ before: 800, text: 'loin' }, { before: 60, text: 'près' }];
  assert.deepEqual([1, 2].map((n) => consigneDite('complete', voice, n)), [true, true]);
  assert.deepEqual([1, 2].map((n) => consigneDite('reduite', voice, n)), [false, true]);
  assert.deepEqual([1, 2].map((n) => consigneDite('alertes', voice, n)), [false, false]);
  assert.equal(consigneDite('coupee', voice, 2), false);
});
