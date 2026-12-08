import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allOutOfOrder, fitsCar, outOfOrderSuffix, stationName } from './charge.ts';

test('allOutOfOrder : en panne seulement si tous les points le sont', () => {
  assert.equal(allOutOfOrder({ total: 2, available: 0, outOfOrder: 2 }), true);
  assert.equal(allOutOfOrder({ total: 2, available: 0, outOfOrder: 0 }), false); // pleine
  assert.equal(allOutOfOrder({ total: 2, available: 0, outOfOrder: 1 }), false);
  assert.equal(allOutOfOrder({ total: 2, available: null, outOfOrder: null }), false); // pas d'état
  assert.equal(allOutOfOrder({ total: 2, available: 0 }), false); // ancienne API
});

test('outOfOrderSuffix', () => {
  assert.equal(outOfOrderSuffix({ total: 4, available: 0, outOfOrder: 1 }), ' · 1 en panne');
  assert.equal(outOfOrderSuffix({ total: 4, available: 3, outOfOrder: 0 }), '');
  assert.equal(outOfOrderSuffix({ total: 2, available: 0, outOfOrder: 2 }), '');
});

test('fitsCar : seulement les bornes qui ont une prise pour la voiture', () => {
  const r5 = ['ccs', 'type2'];
  assert.equal(fitsCar(['chademo'], r5), false); // CHAdeMO seule : pas pour une CCS
  assert.equal(fitsCar(['chademo', 'ccs'], r5), true);
  assert.equal(fitsCar(['type2'], r5), true); // charge lente, mais elle charge
  assert.equal(fitsCar(['ef'], r5), false); // prise domestique : pas une borne
  assert.equal(fitsCar(['chademo'], ['chademo', 'type1']), true); // Nissan Leaf
  assert.equal(fitsCar(['type2'], ['type1']), true); // câble Type 1 vers Type 2
  assert.equal(fitsCar(['ccs'], ['tesla_ccs', 'type2']), true);
  assert.equal(fitsCar([], r5), true); // prises non publiées : on ne cache pas
  assert.equal(fitsCar(['chademo'], null), true); // pas de voiture choisie
  assert.equal(fitsCar(['chademo'], []), true);
});

test('stationName : un identifiant technique laisse place à l’opérateur', () => {
  assert.equal(stationName('LFR3077EVCP03', 'Lidl France'), 'Borne Lidl France');
  assert.equal(stationName('FR*S51*E5100101', ''), 'Borne de recharge');
  assert.equal(stationName('Parking Boulingrin', 'Grand Reims'), 'Parking Boulingrin');
  assert.equal(stationName('IONITY Reims A4', 'Ionity'), 'IONITY Reims A4');
  assert.equal(stationName('', 'Tesla'), 'Borne Tesla');
});
