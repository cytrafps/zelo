import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pointA, suivante, vitesseDemo } from './demo.ts';
import { cumulative, type Route } from './route.ts';

// 1 km plein nord depuis la cathédrale, virage à 500 m, limité à 30 km/h à partir de 800 m.
const coords: [number, number][] = Array.from({ length: 11 }, (_, k) => [4.034, 49.2536 + k * 0.000898]);
const route = {
  distance: 1000,
  duration: 120,
  coordinates: coords,
  steps: [
    { instruction: 'Départ', type: 1, distance: 500, duration: 60, shape: 0 },
    { instruction: 'À droite', type: 10, distance: 500, duration: 60, shape: 5 },
    { instruction: 'Arrivée', type: 4, distance: 0, duration: 0, shape: 10 },
  ],
  limits: [{ at: 0, kmh: 50 }, { at: 800, kmh: 30 }],
} as Route;
const cum = cumulative(coords);

test('vitesse rejouée : 90 % de la limitation, ralentie aux manœuvres, nulle à l’arrivée', () => {
  assert.equal(Math.round(vitesseDemo(route, cum, 100) * 3.6), 45);
  assert.equal(Math.round(vitesseDemo(route, cum, 480) * 3.6), 18);
  assert.equal(Math.round(vitesseDemo(route, cum, 900) * 3.6), 27);
  assert.equal(Math.round(vitesseDemo(route, cum, 995) * 3.6), 18); // l'arrivée est une manœuvre
  assert.equal(vitesseDemo(route, cum, 2000), 0);
});

test('position le long du tracé, cap plein nord', () => {
  const p = pointA(route, cum, 250);
  assert.ok(Math.abs(p.lat - (49.2536 + 0.002245)) < 1e-5);
  assert.equal(p.lon, 4.034);
  assert.ok(p.heading < 0.5 || p.heading > 359.5);
});

test('le trajet rejoué avance d’une seconde à l’autre et s’arrête au bout', () => {
  let s = 0;
  let n = 0;
  let fix;
  while (n < 600) {
    ({ s, fix } = suivante(route, cum, s, 1, n * 1000));
    n++;
    if (fix.speed === 0) break;
  }
  assert.ok(s > 999 && n > 60 && n < 200, `${s} m en ${n} s`);
  assert.equal(fix!.heading, null);
});
