/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { incidentsOn, INCIDENT_RANGE_M, nextIncident, roadKindOf, weatherAlert, type RoadEvent, type WeatherSegment } from './dangers.ts';
import { cumulative, type Route } from './route.ts';

// Vraie réponse de GET /v1/route : gare de Reims → cathédrale, 1 875 m.
const route: Route = JSON.parse(readFileSync(new URL('./testdata/gare-cathedrale.json', import.meta.url), 'utf8'));
const cum = cumulative(route.coordinates);
const on = (i: number): [number, number] => route.coordinates[i];

test('incidentsOn : accidents et véhicules arrêtés sur le tracé, dans l\'ordre de passage', () => {
  const late = route.coordinates.length - 2;
  const events: RoadEvent[] = [
    { id: 'tard', kind: 'accident', road: 'N31', line: [on(late)] },
    { id: 'tot', kind: 'vehicule_arrete', road: 'N31', line: [on(3)] },
    { id: 'travaux', kind: 'travaux', road: 'N31', line: [on(5)] }, // pas une intervention
    { id: 'loin', kind: 'accident', road: 'N2', line: [[3.37, 49.38]] }, // autre route
    { id: 'vide', kind: 'accident', road: 'N2', line: [] },
  ];
  const got = incidentsOn(route, cum, events);
  assert.deepEqual(got.map((i) => i.id), ['tot', 'tard']);
  assert.ok(Math.abs(got[0].at - cum[3]) < 1 && Math.abs(got[1].at - cum[late]) < 1);
  assert.equal(nextIncident(got, cum[3] + 1)?.id, 'tard');
  assert.equal(nextIncident(got, cum[late] + 1), null);
});

test('roadKindOf : autoroute sur un numéro en A, sinon hors agglomération (annonce la plus tôt)', () => {
  for (const s of ['A4', 'A 34', 'Autoroute de l\'Est']) assert.equal(roadKindOf(s), 'autoroute', s);
  for (const s of [undefined, '', 'Boulevard Joffre', 'Avenue de Laon', 'N31']) assert.equal(roadKindOf(s), 'horsAgglo', String(s));
});

test('weatherAlert : 3 km avant sur route, 300 m en ville, puis la part déjà faite, puis rien', () => {
  const segs: WeatherSegment[] = [
    { hazard: 'verglas', fromM: 20_000, toM: 21_000 },
    { hazard: 'brouillard', fromM: 5_000, toM: 7_000 },
  ];
  assert.equal(weatherAlert(segs, 0, 'horsAgglo'), null);
  assert.deepEqual(weatherAlert(segs, 2_500, 'horsAgglo'), { phase: 'avant', hazard: 'brouillard', dans: 2_500, sur: 2_000 });
  assert.equal(weatherAlert(segs, 2_500, 'agglo'), null);
  assert.deepEqual(weatherAlert(segs, 4_800, 'agglo'), { phase: 'avant', hazard: 'brouillard', dans: 200, sur: 2_000 });
  assert.deepEqual(weatherAlert(segs, 6_500, 'autoroute'), { phase: 'dedans', hazard: 'brouillard', reste: 500, fait: 0.75 });
  assert.equal(weatherAlert(segs, 7_000, 'horsAgglo'), null, 'sorti du brouillard, le verglas est encore à 13 km');
  assert.equal(weatherAlert(segs, 17_500, 'horsAgglo')?.hazard, 'verglas');
  assert.equal(weatherAlert([], 0, 'horsAgglo'), null, 'sans réponse de l\'API, rien n\'est inventé');
});

test('INCIDENT_RANGE_M : le premier seuil de l\'autoroute, 1 km', () => {
  assert.equal(INCIDENT_RANGE_M, 1000);
});
