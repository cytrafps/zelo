/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { etiquette, fermee, moinsChere, pourTonPlein } from './prix-carte.ts';

const now = Date.parse('2026-12-21T17:42:00Z');
const ilYa = (jours: number) => new Date(now - jours * 86_400_000).toISOString();
const depuis = { lat: 49.2535, lon: 4.0322 };
/** Station à `metres` au nord de `depuis`, SP95-E10 à `prix`. */
const st = (id: string, metres: number, prix: number, o: { jours?: number; open?: boolean | null } = {}) => ({
  id,
  lat: depuis.lat + metres / 111_195,
  lon: depuis.lon,
  prices: { E10: prix },
  pricedAt: { E10: ilYa(o.jours ?? 0) },
  updatedAt: ilYa(o.jours ?? 0),
  open: o.open,
});
const o = { fuel: 'E10', plein: 40, litresPer100: 6, depuis, now };

test('étiquette : trois décimales au litre, euros du plein', () => {
  assert.equal(etiquette(1.709, 'litre', 40), '1,709');
  assert.equal(etiquette(1.709, 'plein', 40).replace(/\s/g, ' '), '68,36 €');
});

test('le moins cher : prix frais, station ouverte, à égalité la plus proche', () => {
  const stations = [st('loin', 3000, 1.699), st('vieux', 500, 1.599, { jours: 12 }), st('fermee', 400, 1.589, { open: false }), st('pres', 800, 1.699)];
  assert.equal(moinsChere(stations, 'E10', now, depuis)?.id, 'pres');
  assert.equal(moinsChere(stations, 'Gazole', now, depuis), null);
  // Horaires inconnus : comparée comme avant.
  assert.equal(moinsChere([st('a', 900, 1.7, { open: null }), st('b', 300, 1.8)], 'E10', now, depuis)?.id, 'a');
});

test('pour ton plein : plein plus détour, la plus proche en référence, les vieux prix à la fin', () => {
  const total = st('total', 400, 1.789);
  const leclerc = st('leclerc', 3000, 1.709);
  const avia = st('avia', 600, 1.799);
  const inter = st('inter', 2000, 1.599, { jours: 12 });
  const l = pourTonPlein([total, leclerc, avia, inter, st('fermee', 200, 1.5, { open: false })], o);
  assert.deepEqual(
    l.map((x) => x.s.id),
    ['leclerc', 'total', 'avia'],
  );
  // 0,08 €/L × 40 L = 3,20 €, moins 2 × 2,6 km × 1,3 × 6 L/100 km × 1,709 €/L ≈ 0,69 € de carburant.
  assert.ok(l[0].gain !== null && Math.abs(l[0].gain - 2.51) < 0.02, String(l[0].gain));
  assert.equal(l[1].gain, 0, 'la plus proche');
  assert.equal(l[2].gain, null, 'plus chère : pas de gain affiché');
  const tout = pourTonPlein([total, inter], o, 5);
  assert.deepEqual(
    tout.map((x) => [x.s.id, x.ancien, x.gain]),
    [
      ['total', false, 0],
      ['inter', true, null],
    ],
  );
});

test('pour ton plein : une station fermée passe en fin de liste, sans gain, et ne sert pas de référence', () => {
  const pres = st('pres', 200, 1.5, { open: false });
  const l = pourTonPlein([pres, st('total', 400, 1.789), st('leclerc', 3000, 1.709)], o);
  assert.deepEqual(
    l.map((x) => [x.s.id, x.ferme, x.gain === null ? null : x.gain > 0 ? '+' : 0]),
    [
      ['leclerc', false, '+'],
      ['total', false, 0],
      ['pres', true, null],
    ],
  );
});

test('fermée : l’heure d’ouverture, le jour au-delà de 24 h', () => {
  const t = (h: number, min = 0, j = 0) => new Date(2026, 11, 21 + j, h, min).getTime();
  const nuit = t(23, 10);
  assert.equal(fermee(new Date(t(7, 0, 1)).toISOString(), nuit), 'Fermée · ouvre à 7\u00a0h');
  assert.equal(fermee(new Date(t(7, 30, 2)).toISOString(), nuit), `Fermée · ouvre ${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][new Date(t(7, 30, 2)).getDay()]} à 7\u00a0h\u00a030`);
  assert.equal(fermee(null, nuit), 'Fermée');
  assert.equal(fermee(new Date(t(22, 0)).toISOString(), nuit), 'Fermée', 'heure passée');
});
