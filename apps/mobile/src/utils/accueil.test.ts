import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reponseBorne, reponseCarburant, reponseParking, versOu } from './accueil.ts';

const maison = { nom: 'Maison', lat: 49.25, lon: 4.03 };
const travail = { nom: 'Travail', lat: 49.36, lon: 4.17 };
const lieux = { maison, travail };
const a = (h: number, jour = 23) => new Date(2026, 11, jour, h); // le 23 décembre 2026 est un mercredi

test('versOu : au travail le matin depuis la maison, à la maison le soir depuis le travail', () => {
  assert.equal(versOu(lieux, maison, a(7)), 'travail');
  assert.equal(versOu(lieux, travail, a(17)), 'maison');
  assert.equal(versOu(lieux, maison, a(17)), null);
  assert.equal(versOu(lieux, travail, a(9)), null);
  assert.equal(versOu(lieux, { lat: 48.85, lon: 2.35 }, a(7)), null);
});

test('versOu : rien le week-end, sans position ou sans les deux adresses', () => {
  assert.equal(versOu(lieux, maison, a(7, 26)), null);
  assert.equal(versOu(lieux, null, a(7)), null);
  assert.equal(versOu({ maison }, maison, a(7)), null);
});

const ici = { lat: 49.25, lon: 4.03 };
const now = Date.parse('2026-12-23T12:00:00Z');

test('reponseCarburant : le moins cher ouvert, au millième', () => {
  const s = (id: string, prix: number, open = true) => ({ id, lat: 49.25, lon: 4.03, prices: { E10: prix }, updatedAt: '2026-12-23T10:00:00Z', open });
  assert.deepEqual(reponseCarburant([s('a', 1.899), s('b', 1.838), s('c', 1.7, false)], { code: 'E10', nom: 'E10' }, ici, now), { titre: 'E10', valeur: '1,838 €' });
  assert.equal(reponseCarburant([s('a', 1.899)], { code: 'GPLc', nom: 'GPL' }, ici, now), null);
});

test('reponseParking : le tarif de deux heures s’il est connu, sinon la distance', () => {
  const p = (lat: number, cents?: number) => ({ lat, lon: 4.03, fee: true, tariff: cents == null ? null : { stays: [{ minutes: 60, cents: 1 }, { minutes: 120, cents }] } });
  assert.deepEqual(reponseParking([p(49.25, 420), p(49.26, 360), p(49.25)], ici), { titre: 'Parking 2 h', valeur: '3,60 €' });
  assert.deepEqual(reponseParking([p(49.26), p(49.253)], ici), { titre: 'Parking', valeur: '330 m' });
  assert.equal(reponseParking([], ici), null);
});

test('reponseBorne : libre d’abord, jamais réservée, en panne ou sans la bonne prise', () => {
  const b = (lat: number, available: number | null, x = {}) => ({ lat, lon: 4.03, sockets: ['ccs'], total: 2, available, reserved: false, ...x });
  assert.deepEqual(reponseBorne([b(49.251, 0), b(49.253, 1), b(49.2505, 2, { reserved: true })], ['ccs'], ici), { titre: 'Borne libre', valeur: '330 m' });
  assert.deepEqual(reponseBorne([b(49.253, null), b(49.251, 0, { outOfOrder: 2 })], null, ici), { titre: 'Borne', valeur: '330 m' });
  assert.equal(reponseBorne([b(49.251, 1, { sockets: ['t2'] })], ['ccs'], ici), null);
});
