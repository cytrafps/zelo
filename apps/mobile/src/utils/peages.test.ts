import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextToll, tollsOn, tollText } from './peages.ts';
import { cumulative, type Route, type TollStop } from './route.ts';

/** Une ligne droite vers le nord, un point tous les ~111 m, sur ~11 km. */
const coordinates = Array.from({ length: 101 }, (_, i): [number, number] => [4, 49 + i / 1000]);
const cum = cumulative(coordinates);
const trajet = (stops?: TollStop[]): Route => ({ distance: cum.at(-1)!, duration: 600, coordinates, steps: [], toll: { price: 0, complete: true, gares: [], stops } });

test('péages : posés sur le tracé, dans l’ordre ; une API plus ancienne n’en donne pas', () => {
  const t = tollsOn(trajet([{ lat: 49.02, lon: 4.0001, kind: 'ticket' }, { lat: 49.08, lon: 4, kind: 'paiement', price: 14.6 }]), cum);
  assert.deepEqual(t.map((x) => [Math.round(x.at / 10), x.kind]), [[223, 'ticket'], [891, 'paiement']]);
  assert.deepEqual(tollsOn(trajet(), cum), []);
  assert.deepEqual(tollsOn({ ...trajet(), toll: undefined }, cum), []);
});

test('péage annoncé : en approche, avant la prochaine manœuvre, plus après le passage', () => {
  const tolls = [{ lat: 0, lon: 0, at: 5000 }, { lat: 0, lon: 0, at: 9000 }];
  assert.equal(nextToll(tolls, 3900, 8000, 'autoroute'), null); // encore à 1,1 km
  assert.equal(nextToll(tolls, 4100, 8000, 'autoroute')?.dans, 900);
  assert.equal(nextToll(tolls, 4100, 8000, 'horsAgglo'), null);
  assert.equal(nextToll(tolls, 4100, 500, 'autoroute'), null); // la bretelle d'abord
  assert.equal(nextToll(tolls, 5000, 8000, 'autoroute'), null);
  assert.equal(nextToll(tolls, 8500, 8000, 'autoroute')?.toll, tolls[1]);
  assert.equal(nextToll(tolls, 9001, 8000, 'autoroute'), null);
});

test('péage : le ticket, le prix, ou seulement « Péage »', () => {
  const t = { lat: 0, lon: 0 };
  assert.equal(tollText({ ...t, kind: 'ticket' }), 'Péage, ticket à prendre');
  assert.equal(tollText({ ...t, kind: 'paiement', price: 14.6 }), 'Péage, 14,60 €');
  assert.equal(tollText({ ...t, kind: 'paiement' }), 'Péage');
  assert.equal(tollText(t), 'Péage');
});
