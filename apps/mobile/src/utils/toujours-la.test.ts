/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { cumulative, type Route } from './route.ts';
import { AFTER_M, CLEAR_M, FORGET_M, passedOn, toAsk } from './toujours-la.ts';

// Vraie réponse de GET /v1/route : gare de Reims → cathédrale, 1 875 m.
const route: Route = JSON.parse(readFileSync(new URL('./testdata/gare-cathedrale.json', import.meta.url), 'utf8'));
const cum = cumulative(route.coordinates);
const at = (i: number) => ({ lon: route.coordinates[i][0], lat: route.coordinates[i][1] });

test('passedOn : les signalements des autres sur le tracé, une zone à la fin de sa section', () => {
  const mid = Math.floor(route.coordinates.length / 2);
  const got = passedOn(
    route,
    cum,
    [
      { id: 1, kind: 'travaux', ...at(mid) },
      { id: 2, kind: 'nid', ...at(3) },
      { id: 3, kind: 'zone_danger', ...at(mid), zoneM: 300 },
      { id: 4, kind: 'travaux', ...at(5) }, // le mien
      { id: 5, kind: 'place_liberee', ...at(6) }, // pas sur la chaussée
      { id: 6, kind: 'bouchon', lat: 49.38, lon: 3.37 }, // autre route
    ],
    new Set([4]),
  );
  assert.deepEqual(got.map((p) => p.id), [2, 1, 3]);
  assert.ok(Math.abs(got[2].at - (cum[mid] + 150)) < 1);
});

test('toAsk : après 50 m, avant 2 km, une fois, jamais près d\'une manœuvre', () => {
  const passed = [{ id: 1, kind: 'travaux', at: 1000 }];
  const none = new Set<number>();
  assert.equal(toAsk(passed, none, 1000 + AFTER_M - 1, 500), null);
  assert.equal(toAsk(passed, none, 1000 + AFTER_M, 500)?.id, 1);
  assert.equal(toAsk(passed, none, 1000 + AFTER_M, CLEAR_M - 1), null);
  assert.equal(toAsk(passed, none, 1000 + FORGET_M + 1, 500), null);
  assert.equal(toAsk(passed, new Set([1]), 1100, 500), null);
});
