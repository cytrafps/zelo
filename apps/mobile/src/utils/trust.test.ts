import assert from 'node:assert/strict';
import { test } from 'node:test';

import { badge, freeShown, headline, pointToConfirm, proofLine, reliabilityLine, type Trust } from './trust.ts';

const now = Date.parse('2026-12-02T14:07:00Z');
const ago = (min: number) => new Date(now - min * 60_000).toISOString();
const t = (o: Partial<Trust>): Trust => ({ pFree: 0.5, pWorks: 0.9, state: 'libre', evidence: 1, lastSeenAt: ago(2), checks: 0, lastCheckAt: null, ...o });

test('badge : vérifiée seulement avec une preuve terrain récente et sûre', () => {
  assert.equal(badge(t({ pFree: 0.88, checks: 3, lastCheckAt: ago(6), evidence: 4 }), now), 'ok');
  assert.equal(badge(t({ pFree: 0.88, checks: 3, lastCheckAt: ago(31), evidence: 4 }), now), null, 'preuve de plus de 30 min');
  assert.equal(badge(t({ pFree: 0.7, checks: 1, lastCheckAt: ago(2), evidence: 2 }), now), null, 'sous 80 %');
  assert.equal(badge(t({ pFree: 0.9 }), now), null, "l'opérateur seul ne vérifie rien");
  assert.equal(badge(t({ state: 'en_panne', pWorks: 0.1, pFree: 0.05, checks: 2, lastCheckAt: ago(5), evidence: 3 }), now), 'ok');
});

test('badge : douteuse, inconnue', () => {
  assert.equal(badge(t({ state: 'incertain', checks: 1, lastCheckAt: ago(40), evidence: 2 }), now), 'doute');
  assert.equal(badge(t({ state: 'incertain', checks: 0 }), now), null, "occupation inconnue de l'opérateur : pas une contradiction");
  assert.equal(badge(t({ evidence: 0, lastSeenAt: null }), now), 'inc');
  assert.equal(badge(undefined, now), 'inc', 'ancienne API');
  assert.equal(badge(t({ state: 'incertain', checks: undefined }), now), null, 'ancienne API sans checks');
});

test('headline', () => {
  assert.equal(headline(t({}), null), 'Libre');
  assert.equal(headline(t({ state: 'incertain', pWorks: 0.4 }), 'doute'), 'Peut-être en panne');
  assert.equal(headline(t({ state: 'incertain', pWorks: 0.8 }), 'doute'), 'Peut-être occupée');
  assert.equal(headline(t({ evidence: 0 }), 'inc'), 'État inconnu');
});

test('proofLine et reliabilityLine', () => {
  assert.equal(proofLine(t({ pFree: 0.88, lastSeenAt: ago(6), checks: 3 }), now), 'Vue il y a 6 min, 3 confirmations');
  assert.equal(proofLine(t({ pFree: 0.64, checks: 1 }), now), 'Vue il y a 2 min, 1 confirmation');
  assert.match(proofLine(t({ evidence: 0 }), now), /Aucune information/);
  assert.equal(reliabilityLine(0.95), 'Informations fiables');
  assert.equal(reliabilityLine(0.86), 'Informations souvent justes');
  assert.equal(reliabilityLine(0.5), 'Informations souvent fausses');
});

test('freeShown : le repère dit la même chose que la fiche', () => {
  assert.equal(freeShown(1, t({ state: 'incertain', checks: 1 }), 'doute'), 0);
  assert.equal(freeShown(2, t({ state: 'occupee', checks: 2 }), null), 0);
  assert.equal(freeShown(2, t({ state: 'occupee', checks: 0 }), null), 2, "l'opérateur seul garde son chiffre");
  assert.equal(freeShown(null, t({}), 'inc'), null);
});

test('pointToConfirm : le point le plus sûrement libre', () => {
  const a = { id: 'a', trust: t({ pFree: 0.2 }) };
  const b = { id: 'b', trust: t({ pFree: 0.7 }) };
  assert.equal(pointToConfirm([a, b])?.id, 'b');
  assert.equal(pointToConfirm([]), null);
});
