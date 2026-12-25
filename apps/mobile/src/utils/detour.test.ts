/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ageJours, ancien, datePrix, ouverteProche, verdictDetour } from './detour.ts';

const now = Date.parse('2026-12-14T09:00:00Z');
const ilYa = (jours: number) => new Date(now - jours * 86_400_000).toISOString();
const depuis = { lat: 49.25, lon: 4.03 };
/** Station à `metres` au nord de `depuis`, SP95-E10 à `prix`. */
const st = (id: string, metres: number, prix: number, jours = 0, open?: boolean | null) => ({
  id,
  lat: depuis.lat + metres / 111_195,
  lon: depuis.lon,
  prices: { E10: prix },
  pricedAt: { E10: ilYa(jours) },
  updatedAt: ilYa(jours),
  open,
});
const o = { fuel: 'E10', litresPer100: 6.5, plein: 40, depuis, now };

test('vaut le détour : 8 c/L sur 40 L, moins 1,7 km aller-retour', () => {
  const total = st('total', 400, 1.919);
  const inter = st('inter', 2100, 1.839);
  const v = verdictDetour(inter, [total, inter], o);
  // 3,20 € − 2 × 1,7 km × 1,3 × 6,5 L/100 km × 1,839 €/L ≈ 2,67 €.
  assert.ok(v?.vaut && Math.abs(v.gain - 2.67) < 0.01, JSON.stringify(v));
});

test('ne vaut pas le détour : la plus proche est proposée', () => {
  const total = st('total', 400, 1.919);
  const leclerc = st('leclerc', 8000, 1.899); // 0,80 € de moins, ≈ 2,44 € d'aller-retour en plus
  const v = verdictDetour(leclerc, [total, leclerc], o);
  assert.ok(v && !v.vaut && v.plutot.id === 'total' && Math.round(v.metres) === 400);
});

test('rien à dire', () => {
  const total = st('total', 400, 1.919);
  // Écart sous 1 € : revient au même.
  assert.equal(verdictDetour(st('a', 900, 1.899), [total], o), null);
  // La plus proche n'a pas de détour.
  assert.equal(verdictDetour(total, [total, st('b', 2000, 1.7)], o), null);
  // Prix ancien ici, ou seule station voisine au prix ancien : pas de comparaison.
  assert.equal(verdictDetour(st('c', 2100, 1.7, 9), [total], o), null);
  assert.equal(verdictDetour(st('d', 2100, 1.7), [st('vieux', 400, 1.919, 9)], o), null);
  // Carburant non vendu (ou en rupture : absent de prices).
  assert.equal(verdictDetour(st('e', 2100, 1.7), [total], { ...o, fuel: 'Gazole' }), null);
});

test('station fermée : jamais conseillée, jamais en référence (#367)', () => {
  const total = st('total', 400, 1.919);
  const inter = st('inter', 2100, 1.839);
  // Fermée ici : pas de « Vaut le détour ».
  assert.equal(verdictDetour(st('inter', 2100, 1.839, 0, false), [total, inter], o), null);
  // La plus proche est fermée : on ne la propose pas « plutôt ».
  const leclerc = st('leclerc', 8000, 1.899);
  assert.equal(verdictDetour(leclerc, [st('total', 400, 1.919, 0, false), leclerc], o), null);
  // Horaires inconnus (null) ou ouverte : comparée comme avant.
  assert.ok(verdictDetour(st('inter', 2100, 1.839, 0, null), [st('total', 400, 1.919, 0, true), inter], o)?.vaut);
});

test('âge des prix', () => {
  assert.equal(ageJours(ilYa(7.5), now), 7);
  assert.equal(ancien(ilYa(7.5), now), false);
  assert.equal(ancien(ilYa(8), now), true);
  // Sans date par carburant (ancienne API) : la dernière mise à jour de la station.
  assert.equal(datePrix({ ...st('f', 0, 1.8), pricedAt: undefined }, 'E10'), ilYa(0));
});

test('station fermée : la plus proche ouverte qui vend ce carburant', () => {
  const pont = st('pont', 1300, 1.789, 0, false);
  const fermee = st('fermee', 300, 1.699, 0, false);
  const gazole = { ...st('gazole', 400, 1.7), prices: { B7: 1.699 } };
  const total = st('total', 600, 1.829);
  const inconnue = st('inconnue', 900, 1.8, 0, null);
  const r = ouverteProche(pont, [pont, fermee, gazole, total, inconnue], 'E10', depuis);
  assert.equal(r?.s.id, 'total');
  assert.ok(r && Math.abs(r.metres - 600) < 1);
  assert.equal(ouverteProche(pont, [pont, fermee], 'E10', depuis), null);
  assert.equal(ouverteProche(pont, [pont, fermee, gazole], null, depuis)?.s.id, 'gazole', 'sans carburant choisi : la plus proche ouverte');
});
