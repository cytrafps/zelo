import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bornes, contient, COTES, coupureNotable, estimeMo, LIMITE_MO, nomDuCentre, plusGrandCarre, tuiles, versionDe, ZOOM_MAX, ZOOM_PESEE, zoomPour } from './hors-ligne.ts';

const REIMS = { lat: 49.2583, lon: 4.0317 };
const PARIS = { lat: 48.8566, lon: 2.3522 };

test('carré : de la bonne taille, et sous les 3 000 tuiles d’OpenFreeMap partout en France', () => {
  const b = bornes(REIMS, 50);
  assert.ok(contient(b, REIMS));
  assert.ok(contient(b, { lat: 49.043, lon: 3.96 }), 'Épernay');
  assert.ok(!contient(b, { lat: 48.957, lon: 4.363 }), 'Châlons');
  for (const lat of [42, 46, 51]) {
    let n = 0;
    for (let z = 0; z <= ZOOM_MAX; z++) n += tuiles(bornes({ lat, lon: 3 }, COTES[0]), z).length;
    assert.ok(n > 900 && n < 3000, `${lat} : ${n}`);
  }
  assert.equal(tuiles(b, ZOOM_PESEE).length, 81);
});

test('taille : à 20 % près des carrés mesurés', () => {
  // [tuiles de zoom 12, leur poids total en Mo, total mesuré en Mo, sans les polices]
  for (const [n, z12, mesure] of [
    [81, 1.27, 17.9], // Reims, 50 km, compté tuile par tuile
    [81, 5.14, 95.1], // Paris, 50 km
    [12, 1.49, 34.0], // Paris, 15 km
    [64, 3.19, 51.0], // Lyon, 50 km
    [64, 2.74, 41.0], // Lille, 40 km
    [81, 1.03, 11.7], // Rethel, 50 km
    [72, 2.14, 27.6], // Brest, 50 km
    [64, 1.1, 13.1], // Mende, 50 km
  ] as const) {
    const mo = estimeMo(Array.from({ length: n }, () => (z12 * 1e6) / n)) - 4;
    assert.ok(Math.abs(mo / mesure - 1) < 0.2, `${mo.toFixed(1)} au lieu de ${mesure}`);
  }
});

test('ville dense : le carré se réduit, à la campagne il reste entier', () => {
  const poids = (centre: typeof REIMS, octets: number) => new Map(tuiles(bornes(centre, 50), ZOOM_PESEE).map((t) => [t, octets]));
  assert.equal(plusGrandCarre(REIMS, poids(REIMS, 16_000)).cote, 50);
  const paris = plusGrandCarre(PARIS, poids(PARIS, 110_000));
  assert.ok(paris.cote < 30 && paris.mo <= LIMITE_MO, JSON.stringify(paris));
  // Même trop lourd partout, un carré est toujours proposé.
  assert.equal(plusGrandCarre(PARIS, poids(PARIS, 900_000)).cote, 15);
});

test('zoom : 50 km dans 336 points à Reims', () => {
  assert.ok(Math.abs(zoomPour(50, REIMS.lat, 336) - 8.42) < 0.02);
});

test('nom : la ville l’emporte sur le village plus proche, sauf si elle est loin', () => {
  const cernay = { nom: 'Cernay', classe: 'village', lat: 49.264, lon: 4.105 };
  const reims = { nom: 'Reims', classe: 'city', ...REIMS };
  assert.equal(nomDuCentre([cernay, reims], { lat: 49.262, lon: 4.07 }), 'Reims');
  assert.equal(nomDuCentre([cernay, reims], { lat: 49.264, lon: 4.104 }), 'Cernay');
  assert.equal(nomDuCentre([], REIMS), null);
});

test('version des tuiles et coupure', () => {
  assert.equal(versionDe('https://tiles.openfreemap.org/planet/20261227_080001_pt/{z}/{x}/{y}.pbf'), '20261227_080001_pt');
  assert.equal(versionDe('https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf'), null);
  assert.deepEqual([coupureNotable(null, 1e9), coupureNotable(1e9, 1e9 + 119_000), coupureNotable(1e9, 1e9 + 120_000)], [false, false, true]);
});
