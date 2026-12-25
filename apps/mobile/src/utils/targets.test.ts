/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { defaultStop, forVehicle, sameTarget, sheltered, stopNeedsOptions, targetPoint, targets, tooLow, needsWalk } from './targets.ts';

const cinema = { lat: 49.2556, lon: 4.0262 };
const p = (id: string, dLat: number, fee: boolean | null = true) => ({ id, name: id, lat: cinema.lat + dLat, lon: cinema.lon, fee });
const b = (id: string, dLat: number, available: number | null) => ({ id, name: id, lat: cinema.lat + dLat, lon: cinema.lon, maxPowerKw: 22, available });

test('targets : deux parkings les plus proches, la borne libre la plus proche, puis la dépose', () => {
  const t = targets(cinema, [p('loin', 0.005), p('erlon', 0.002), p('boulingrin', 0.003, false), p('trop-loin', 0.02)], [
    b('occupee', 0.001, 0),
    b('erlon', 0.002, 2),
  ]);
  assert.deepEqual(
    t.map((x) => (x.kind === 'dropoff' ? 'dropoff' : `${x.kind}:${x.item.id}`)),
    ['parking:erlon', 'parking:boulingrin', 'charge:erlon', 'dropoff'],
  );
  assert.ok(t[0].kind === 'parking' && t[0].walk > 200 && t[0].walk < 250);
});

test('targets : sans parking à moins de 800 m, seule la dépose reste', () => {
  assert.deepEqual(targets(cinema, [p('trop-loin', 0.02)], [b('inconnue', 0.001, null)]), [{ kind: 'dropoff' }]);
});

test('targetPoint et sameTarget', () => {
  const [erlon, , dropoff] = targets(cinema, [p('erlon', 0.002), p('autre', 0.004)], []);
  assert.deepEqual(targetPoint(dropoff, cinema), cinema);
  assert.equal(targetPoint(erlon, cinema).lat, cinema.lat + 0.002);
  assert.ok(sameTarget(erlon, { ...erlon }) && !sameTarget(erlon, dropoff));
});

test("needsWalk : pas de trajet à pied quand on se gare à destination", () => {
  const p = { id: 'p', name: 'Erlon', fee: true, lat: 49.25, lon: 4.03 };
  assert.equal(needsWalk({ kind: 'parking', item: p, walk: 0 }), false);
  assert.equal(needsWalk({ kind: 'parking', item: p, walk: 210 }), true);
  assert.equal(needsWalk({ kind: 'dropoff' }), false);
});

test('forVehicle : arceaux à vélo, places motos en tête à moto, parkings voiture sinon', () => {
  const car = p('erlon', 0.002);
  const rack = { ...p('arceaux', 0.0005), vehicle: 'bike' as const };
  const moto = { ...p('motos', 0.001), vehicle: 'moto' as const };
  const far = { ...p('arceaux-loin', 0.004), vehicle: 'bike' as const }; // 440 m : trop loin à vélo
  const deux = { ...b('deux-roues', 0.001, 2), twoWheels: true };
  const t = targets(cinema, [car, rack, moto, far], [b('auto', 0.001, 2), deux]);
  const ids = (v: 'car' | 'moto' | 'bike') => forVehicle(t, v).map((x) => (x.kind === 'dropoff' ? 'dropoff' : `${x.kind}:${x.item.id}`));
  assert.deepEqual(ids('bike'), ['parking:arceaux', 'dropoff']);
  // À moto, la borne deux-roues plutôt que la plus proche.
  assert.deepEqual(ids('moto'), ['parking:motos', 'parking:erlon', 'charge:deux-roues', 'dropoff']);
  assert.ok(!ids('car').includes('parking:arceaux') && !ids('car').includes('parking:motos'));
});

test('à l’abri : souterrain, à étages ou couvert', () => {
  const p = (kind: string, covered = false) => ({ kind: 'parking' as const, walk: 100, item: { id: kind, name: '', fee: null, lat: 0, lon: 0, kind, covered } });
  assert.equal(sheltered(p('underground')), true);
  assert.equal(sheltered(p('multi-storey')), true);
  assert.equal(sheltered(p('surface')), false);
  assert.equal(sheltered(p('surface', true)), true);
  assert.equal(sheltered({ kind: 'dropoff' }), false);
});

test('targets : un SUV (2,15 m) ne se voit jamais proposer un parking trop bas', () => {
  const h = (id: string, dLat: number, maxHeight: number | null) => ({ ...p(id, dLat), maxHeight });
  const parkings = [h('erlon', 0.002, 1.9), h('boulingrin', 0.003, 2.0), h('cathedrale', 0.004, null), h('gare', 0.005, 2.6)];
  const ids = (t: ReturnType<typeof targets>) => t.map((x) => (x.kind === 'dropoff' ? 'dropoff' : `${x.kind}:${x.item.id}`));
  // SUV : les deux qui passent d'abord, puis les deux plus proches, montrés « Trop bas ».
  const suv = targets(cinema, parkings, [], [], 2.15);
  assert.deepEqual(ids(suv), ['parking:cathedrale', 'parking:gare', 'parking:erlon', 'parking:boulingrin', 'dropoff']);
  assert.deepEqual(suv.map((t) => tooLow(t, 2.15)), [false, false, true, true, false]);
  // Polo (1,44 m) ou véhicule inconnu : les deux plus proches, comme avant.
  assert.deepEqual(ids(targets(cinema, parkings, [], [], 1.44)), ['parking:erlon', 'parking:boulingrin', 'dropoff']);
  assert.deepEqual(ids(targets(cinema, parkings, [])), ['parking:erlon', 'parking:boulingrin', 'dropoff']);
  assert.equal(tooLow(suv[2]!, null), false);
});

test("defaultStop : en voiture, droit à la destination ; ni relais, ni borne, ni parking d'office", () => {
  const relais = { parking: p('relais', 0.03), journeys: [{ finalWalk: 200 }] };
  const t = targets(cinema, [p('erlon', 0.002)], [b('borne', 0.001, 2)], [relais]);
  assert.equal(t.length, 4);
  assert.equal(defaultStop(t, 'car', null)?.kind, 'dropoff');
  assert.equal(defaultStop(t, 'moto', null)?.kind, 'dropoff');
});

test("stopNeedsOptions : sans attendre les choix, l'arrêt d'office est déjà le bon, sauf à vélo", () => {
  const rack = { ...p('arceaux', 0.0005), vehicle: 'bike' as const };
  const moto = { ...p('motos', 0.001), vehicle: 'moto' as const };
  const t = targets(cinema, [p('erlon', 0.002), rack, moto], [b('borne', 0.001, 2)]);
  for (const v of ['car', 'moto', 'bike'] as const) assert.equal(defaultStop(t, v, 1.6)?.kind !== 'dropoff', stopNeedsOptions(v), v);
});

test('defaultStop : un lieu précis reste l’arrêt, un parking trop bas jamais', () => {
  const [erlon] = targets(cinema, [p('erlon', 0.002)], []);
  assert.equal(defaultStop([erlon], 'car', null), erlon);
  const [bas] = targets(cinema, [{ ...p('bas', 0.002), maxHeight: 1.9 }], []);
  assert.equal(defaultStop([bas], 'car', 2.15), undefined);
});
