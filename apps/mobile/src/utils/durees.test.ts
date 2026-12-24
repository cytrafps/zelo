import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleDuree, Durees } from './durees.ts';

test('cleDuree : le même départ à 1 km près, une destination au mètre', () => {
  const vers = { lat: 49.36, lon: 4.17 };
  assert.equal(cleDuree({ lat: 49.2511, lon: 4.0302 }, vers), cleDuree({ lat: 49.2539, lon: 4.0341 }, vers));
  assert.notEqual(cleDuree({ lat: 49.25, lon: 4.03 }, vers), cleDuree({ lat: 49.25, lon: 4.03 }, { lat: 49.361, lon: 4.17 }));
});

test('Durees : une durée vaut 10 minutes', () => {
  const d = new Durees();
  d.garder('a', { secondes: 540, metres: 6000 }, 0);
  assert.equal(d.lire('a', 9 * 60_000)?.secondes, 540);
  assert.equal(d.lire('a', 10 * 60_000), null);
  assert.equal(d.lire('b', 0), null);
});
