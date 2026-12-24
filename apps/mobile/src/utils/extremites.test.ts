import assert from 'node:assert/strict';
import { test } from 'node:test';

import { inverse, maPosition, surPlace } from './extremites.ts';

const lieu = (id: string, lat: number, lon: number) => ({ id, label: id, name: id, detail: '', lat, lon });
const lille = lieu('Lille', 50.6366, 3.0706);
const marseille = lieu('Marseille', 43.3026, 5.3691);
const reims = { lat: 49.2583, lon: 4.0317 };

test('inverser échange les deux lieux, et revient au même en le refaisant', () => {
  const retour = inverse(lille, marseille, null);
  assert.deepEqual(retour, { origine: marseille, destination: lille });
  assert.deepEqual(inverse(marseille, lille, null), { origine: lille, destination: marseille });
});

test('depuis sa position : elle devient l’arrivée, puis redevient le départ', () => {
  const retour = inverse(null, marseille, reims)!;
  assert.deepEqual(retour, { origine: marseille, destination: maPosition(reims) });
  assert.deepEqual(inverse(retour.origine, retour.destination, reims), { origine: null, destination: marseille });
  assert.equal(inverse(null, marseille, null), null);
});

test('on part de sa position ou d’un lieu à moins d’un kilomètre', () => {
  assert.equal(surPlace(null, null), true);
  assert.equal(surPlace(lille, reims), false);
  assert.equal(surPlace(lille, null), false);
  assert.equal(surPlace(lieu('gare', 49.2592, 4.0244), reims), true);
});
