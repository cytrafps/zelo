import assert from 'node:assert/strict';
import { test } from 'node:test';

import { consigne, enToutesLettres, enUneLigne, sortieTexte, suivante } from './consigne.ts';
import type { Step } from './route.ts';

const etape = (s: Partial<Step>): Step => ({ instruction: 'Tournez.', type: 10, distance: 100, duration: 10, shape: 0, ...s });
const steps = [
  etape({ street: 'Rue de Mars' }),
  etape({ type: 26, distance: 40, roundaboutExit: 2, toward: ['A 34', 'Rethel'], street: 'Route de Witry' }),
  etape({ type: 27, distance: 90, street: 'Route de Witry' }),
  etape({ type: 20, exit: '23', toward: ['Bazancourt'] }),
];

test('sortieTexte : première au féminin, puis ordinaux', () => {
  assert.equal(sortieTexte(1), '1ʳᵉ sortie');
  assert.equal(sortieTexte(3), '3ᵉ sortie');
});

test('dans le rond-point, le numéro et le panneau de l’entrée restent', () => {
  for (const i of [1, 2]) {
    const c = consigne(steps, i);
    assert.equal(c?.sortie, 2);
    assert.deepEqual(c?.panneau, { numero: undefined, vers: 'A 34, Rethel' });
  }
});

test('sans sortie ni panneau (virage, API plus ancienne) : la rue', () => {
  const c = consigne(steps, 0);
  assert.equal(c?.sortie, undefined);
  assert.equal(c?.panneau, undefined);
  assert.equal(c && enToutesLettres(c), 'Rue de Mars');
  assert.equal(consigne(steps, 9), null);
});

test('« puis » saute la sortie du rond-point et additionne sa distance', () => {
  assert.equal(suivante(steps, 0)?.consigne.step, steps[1]);
  const apres = suivante(steps, 1);
  assert.equal(apres?.consigne.step, steps[3]);
  assert.equal(apres?.distance, 130);
  assert.equal(suivante(steps, 3), null);
});

test('textes : une ligne pour « puis », toutes lettres pour la notification', () => {
  const [rond, bretelle] = [consigne(steps, 1)!, consigne(steps, 3)!];
  assert.equal(enUneLigne(rond), 'au rond-point, 2ᵉ sortie');
  assert.equal(enUneLigne(bretelle), 'sortie 23');
  assert.equal(enToutesLettres(rond), '2ᵉ sortie, direction A 34, Rethel');
  assert.equal(enToutesLettres(bretelle), 'sortie 23, direction Bazancourt');
  assert.equal(enToutesLettres(consigne([etape({})], 0)!), 'Tournez.');
});
