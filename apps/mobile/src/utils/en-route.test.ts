import assert from 'node:assert/strict';
import { test } from 'node:test';

import { approche, etapes, morceaux, signalementDevant } from './en-route.ts';

const vide = { signalements: [], incidents: [], zones: [], meteo: [] };

test('étapes : devant seulement, du plus proche au plus loin, cinq au plus', () => {
  const e = etapes(
    {
      signalements: [{ id: 1, kind: 'travaux', at: 100 }, { id: 2, kind: 'travaux', at: 900, street: 'Rue de Vesle' }],
      incidents: [{ id: 'a', kind: 'accident', at: 3000 }],
      zones: [{ id: 7, fromM: 4500, toM: 6500 }],
      meteo: [{ hazard: 'pluie forte', fromM: 2000, toM: 5000 }],
    },
    500,
  );
  assert.deepEqual(e.map((x) => [x.cle, x.dans, x.sur]), [['s2', 400, undefined], ['mpluie forte2000', 1500, 3000], ['ia', 2500, undefined], ['z7', 4000, 2000]]);
  const beaucoup = Array.from({ length: 9 }, (_, i) => ({ id: i, kind: 'objet', at: 1000 + i }));
  assert.equal(etapes({ ...vide, signalements: beaucoup }, 0).length, 5);
});

test('étapes : dans une section, distance nulle et ce qu’il en reste', () => {
  const [z] = etapes({ ...vide, zones: [{ id: 1, fromM: 1000, toM: 3000 }] }, 1500);
  assert.deepEqual([z.dans, z.sur], [0, 1500]);
  assert.deepEqual(etapes({ ...vide, zones: [{ id: 1, fromM: 1000, toM: 3000 }] }, 3000), []);
});

test('signalement devant : à portée seulement, la barre se remplit, plus rien une fois passé', () => {
  const p = [{ id: 1, kind: 'travaux', at: 1000 }, { id: 2, kind: 'objet', at: 1500 }];
  assert.equal(signalementDevant(p, 300, 'horsAgglo'), null);
  const s = signalementDevant(p, 700, 'horsAgglo')!;
  assert.deepEqual([s.id, s.dans, s.fait], [1, 300, 0.5]);
  assert.equal(signalementDevant(p, 1000, 'horsAgglo')!.id, 2);
  assert.equal(signalementDevant(p, 1500, 'horsAgglo'), null);
  assert.deepEqual([approche(900, 600), approche(0, 600)], [0, 1]);
});

test('morceaux : une zone en ville, plusieurs de moins d’un degré sur un long trajet', () => {
  assert.equal(morceaux([[4.03, 49.25], [4.05, 49.26]]).length, 1);
  const long = Array.from({ length: 301 }, (_, i): [number, number] => [2 + i * 0.01, 48.8]); // 3 degrés
  const m = morceaux(long);
  assert.ok(m.length >= 4, String(m.length));
  assert.ok(m.every(([w, s, e, n]) => e - w <= 1 && n - s <= 1));
  assert.ok(long.every(([lon, lat]) => m.some(([w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n)));
  assert.deepEqual(morceaux([]), []);
});
