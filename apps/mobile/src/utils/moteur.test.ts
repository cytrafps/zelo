import assert from 'node:assert/strict';
import { test } from 'node:test';

import { avancer, suivre } from './moteur.ts';
import { OFF_ROUTE_FOR_MS, type Route } from './route.ts';

// Un kilomètre vers le nord, puis 500 m vers l'est : un seul virage à droite.
const M_LAT = 1 / 111_195;
const M_LON = M_LAT / Math.cos((49 * Math.PI) / 180);
const nord = (m: number) => ({ lat: 49 + m * M_LAT, lon: 4 });
const est = (m: number) => ({ lat: 49 + 1000 * M_LAT, lon: 4 + m * M_LON });
const point = (p: { lat: number; lon: number }): [number, number] => [p.lon, p.lat];
const route: Route = {
  distance: 1500,
  duration: 150,
  coordinates: [nord(0), nord(500), nord(1000), est(500)].map(point),
  steps: [
    { instruction: 'Partez.', type: 1, distance: 1000, duration: 100, shape: 0 },
    { instruction: 'Tournez à droite.', street: 'Rue de Mars', type: 10, distance: 500, duration: 50, shape: 2, voice: [{ before: 300, text: 'Dans 300 mètres, tournez à droite.' }, { before: 50, text: 'Tournez à droite.' }] },
    { instruction: 'Vous êtes arrivé.', type: 4, distance: 0, duration: 0, shape: 3 },
  ],
  limits: [{ at: 0, kmh: 50 }, { at: 1000, kmh: 30 }],
};

test('une position donne la manœuvre, ce qui reste, la vitesse et la limitation', () => {
  const { vue, arrive, recalculer } = avancer(suivre(route), { ...nord(400), speed: 13.9 }, 0);
  assert.equal(vue.type, 10);
  assert.equal(vue.texte, 'Rue de Mars');
  assert.ok(Math.abs(vue.dans - 600) < 3 && Math.abs(vue.reste - 1100) < 3);
  assert.equal(vue.vitesse, 50);
  assert.equal(vue.limite, 50);
  assert.equal(Math.round(vue.cap), 0);
  assert.equal(arrive || recalculer, false);
  assert.equal(avancer(suivre(route), est(100), 0).vue.limite, 30);
});

test('la flèche reste sur la route quand le GPS s’en écarte un peu', () => {
  const fix = { lat: nord(400).lat, lon: 4 + 12 * M_LON };
  const { vue } = avancer(suivre(route), fix, 0);
  assert.ok(Math.abs(vue.lon - 4) < 1e-6 && Math.abs(vue.lat - fix.lat) < 1e-5);
  // Trajet quitté : la vraie position et le vrai cap.
  const loin = { lat: fix.lat, lon: 4 + 80 * M_LON, heading: 90 };
  assert.deepEqual([avancer(suivre(route), loin, 0).vue.lon, avancer(suivre(route), loin, 0).vue.cap], [loin.lon, 90]);
});

test('chaque annonce est dite une seule fois', () => {
  let s = suivre(route);
  const dites: string[] = [];
  for (let m = 600; m <= 1000; m += 10) {
    const r = avancer(s, nord(m), m);
    s = r.suivi;
    if (r.dire) dites.push(r.dire);
  }
  assert.deepEqual(dites, ['Dans 300 mètres, tournez à droite.', 'Tournez à droite.']);
});

test('hors du trajet, le recalcul attend cinq secondes', () => {
  const loin = { lat: nord(400).lat, lon: 4 + 200 * M_LON };
  const a = avancer(suivre(route), loin, 1000);
  assert.equal(a.recalculer, false);
  assert.equal(avancer(a.suivi, loin, 1000 + OFF_ROUTE_FOR_MS).recalculer, true);
  // Revenu sur la route entre-temps : on repart de zéro.
  const b = avancer(a.suivi, nord(420), 3000);
  assert.equal(b.suivi.hors, null);
});

test('arrivée au bout du tracé', () => {
  assert.equal(avancer(suivre(route), est(480), 0).arrive, true);
  assert.equal(avancer(suivre(route), est(100), 0).arrive, false);
});
