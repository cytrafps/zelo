/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { incidentsOn, INCIDENT_RANGE_M, nextIncident, roadKindOf, sliceRoute, weatherAlert, zoneAlert, zonesDuTrajet, zonesOn, type RoadEvent, type WeatherSegment } from './dangers.ts';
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

test('zonesOn : la section de zoneM centrée sur le point, bornée au tracé ; rien hors de la route', () => {
  const mid = Math.floor(route.coordinates.length / 2);
  const z = (id: number, at: [number, number], zoneM?: number, kind = 'zone_danger') => ({ id, kind, lon: at[0], lat: at[1], zoneM });
  const got = zonesOn(route, cum, [
    z(1, on(mid), 300),
    z(2, on(mid), 4000), // déborde avant le départ et après l'arrivée
    z(3, [3.37, 49.38], 300), // autre route
    z(4, on(mid), 300, 'bouchon'),
    z(5, on(mid)), // sans longueur : pas une zone
  ]);
  assert.deepEqual(got.map((s) => s.id), [2, 1]);
  assert.equal(got[0].fromM, 0);
  assert.equal(got[0].toM, cum.at(-1));
  assert.ok(Math.abs(got[1].fromM - (cum[mid] - 150)) < 1 && Math.abs(got[1].toM - (cum[mid] + 150)) < 1);
});

test('zonesDuTrajet : liste publique et signalements dans l’ordre, les sections qui se touchent réunies', () => {
  const mid = Math.floor(route.coordinates.length / 2);
  const [lon, lat] = on(mid);
  const signale = { id: 5, kind: 'zone_danger', lon, lat, zoneM: 300 };
  const avec = { ...route, dangers: [{ fromM: 100, toM: 400 }, { fromM: Math.round(cum[mid]), toM: Math.round(cum[mid]) + 300 }] };
  const got = zonesDuTrajet(avec, cum, [signale]);
  assert.deepEqual(got.map((z) => z.id), [-1, 5]);
  assert.equal(got[1].toM, avec.dangers[1].toM);
  assert.ok(Math.abs(got[1].fromM - (cum[mid] - 150)) < 1);
  assert.equal(avec.dangers[1].fromM, Math.round(cum[mid])); // l'itinéraire n'est pas modifié
  assert.deepEqual(zonesDuTrajet(route, cum, []), []); // API plus ancienne : aucune
});

test('zoneAlert : l’entrée selon la route, puis ce qui reste et la part faite', () => {
  const zones = [{ id: 7, fromM: 1000, toM: 1300 }, { id: 8, fromM: 3000, toM: 5000 }];
  assert.equal(zoneAlert(zones, 699, 'agglo'), null);
  assert.deepEqual(zoneAlert(zones, 700, 'agglo'), { phase: 'avant', id: 7, dans: 300 });
  assert.deepEqual(zoneAlert(zones, 100, 'autoroute'), { phase: 'avant', id: 7, dans: 900 });
  assert.deepEqual(zoneAlert(zones, 1150, 'agglo'), { phase: 'dedans', id: 7, reste: 150, fait: 0.5 });
  assert.equal(zoneAlert(zones, 1300, 'agglo'), null);
  assert.deepEqual(zoneAlert(zones, 2500, 'horsAgglo'), { phase: 'avant', id: 8, dans: 500 });
  assert.equal(zoneAlert(zones, 5000, 'autoroute'), null);
});

test('sliceRoute : la section commence et finit aux bonnes distances, en suivant le tracé', () => {
  const part = sliceRoute(route.coordinates, cum, 200, 700);
  const len = cumulative(part).at(-1)!;
  assert.ok(Math.abs(len - 500) < 2, `longueur ${len}`);
  assert.equal(sliceRoute(route.coordinates, cum, 0, cum.at(-1)!).length, route.coordinates.length);
});
