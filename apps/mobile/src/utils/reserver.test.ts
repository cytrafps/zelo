/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { acces, guichet } = await import('./reserver.ts');

const nb = (s: string | null) => s?.replace(/ | /g, ' ') ?? null;
// Gare de Reims Clairmarais P1 (Effia) : palier « jusqu'à 3 h » à 4,10 €.
const p1 = { free: 30, prices: [{ minutes: 60, cents: 180 }, { minutes: 180, cents: 410 }], stays: [{ minutes: 150, cents: 410 }] };

test('guichet : le tarif pour la durée prévue, sinon rien', () => {
  assert.equal(nb(guichet(p1, 150, 'Onepark')), 'Au guichet : 4,10 € pour 2 h 30, la durée prévue. À comparer avec le prix Onepark avant de payer.');
  assert.equal(guichet(p1, 240, 'Onepark'), null);
  assert.equal(guichet(null, 120, 'Onepark'), null);
});

test('acces : la consigne Onepark, rien pour une plateforme inconnue', () => {
  assert.equal(acces('Onepark').length, 2);
  assert.match(acces('Onepark')[0]!, /6 chiffres.*puis #/);
  assert.deepEqual(acces('Autre'), []);
});
