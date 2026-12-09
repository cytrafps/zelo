/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { arrowAngle, bearing, levelLabel, parseCar, withDetails } from './parked.ts';

const at = '2026-12-09T14:05:00.000Z';

test("l'ancien format reste lisible", () => {
  assert.deepEqual(parseCar(JSON.stringify({ lat: 49.25, lon: 4.03, parkedAt: at })), { lat: 49.25, lon: 4.03, parkedAt: at });
});

test('format complet', () => {
  const car = { lat: 49.25, lon: 4.03, parkedAt: at, place: 'Parking Erlon', covered: true, level: -2, spot: 'B14', note: 'Ascenseur', asked: true };
  assert.deepEqual(parseCar(JSON.stringify(car)), car);
});

test('un champ abîmé est ignoré, pas la voiture', () => {
  const car = parseCar(JSON.stringify({ lat: 49.25, lon: 4.03, parkedAt: at, level: 'deux', spot: '  ', note: 3 }));
  assert.deepEqual(car, { lat: 49.25, lon: 4.03, parkedAt: at });
});

test('sans position valable, pas de voiture', () => {
  assert.equal(parseCar(null), null);
  assert.equal(parseCar('pas du json'), null);
  assert.equal(parseCar(JSON.stringify({ lat: '49', lon: 4, parkedAt: at })), null);
  assert.equal(parseCar(JSON.stringify({ lat: 49, lon: 4, parkedAt: 'hier' })), null);
});

test('saisie : un champ vidé est retiré', () => {
  const car = { lat: 49.25, lon: 4.03, parkedAt: at, level: -2, spot: 'B14', note: 'Ascenseur' };
  assert.deepEqual(withDetails(car, { level: -1, spot: ' C3 ', note: '' }), { lat: 49.25, lon: 4.03, parkedAt: at, level: -1, spot: 'C3', asked: true });
});

test('libellés de niveau', () => {
  assert.equal(levelLabel(0), 'RDC');
  assert.equal(levelLabel(-2), '−2');
  assert.equal(levelLabel(3), '3');
});

test('cap et flèche', () => {
  assert.ok(Math.abs(bearing({ lat: 49, lon: 4 }, { lat: 49.01, lon: 4 })) < 0.01, 'plein nord');
  assert.ok(Math.abs(bearing({ lat: 49, lon: 4 }, { lat: 49, lon: 4.01 }) - 90) < 0.1, 'plein est');
  assert.equal(arrowAngle(90, 30), 60);
  assert.equal(arrowAngle(10, 350), 20);
});

test('parking couvert le plus proche', async () => {
  const { nearestCovered } = await import('./parked.ts');
  const p = (name: string, lat: number, kind = 'underground', vehicle = 'car') => ({ name, lat, lon: 4, kind, vehicle });
  const list = [p('Loin', 49.002), p('Surface', 49.0001, 'surface'), p('Motos', 49.0001, 'underground', 'moto'), p('Erlon', 49.0004)];
  assert.equal(nearestCovered({ lat: 49, lon: 4 }, list)?.name, 'Erlon');
  assert.equal(nearestCovered({ lat: 49.01, lon: 4 }, list), null);
});
