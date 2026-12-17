/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  atDoor,
  candidate,
  departAt,
  adresseUtile,
  alleger,
  earlier,
  fermetureSurTrajet,
  ecarter,
  habitude,
  jour,
  nextRdv,
  prevusAVenir,
  pushTrajet,
  quartSuivant,
  rdvKey,
  remindAt,
  repeated,
  SUR_PLACE_M,
  worthReminding,
} from './partir.ts';

// Lundi 14 décembre 2026, heure de Paris (UTC+1).
const at = (h: number, m: number, d = 14) => Date.UTC(2026, 11, d, h - 1, m);
const gare = { lat: 49.2590, lon: 4.0247 }; // gare de Reims
const bureau = { lat: 49.2243, lon: 3.9930 }; // parc d'affaires de Bezannes
const MIN = 60_000;

test('departAt : rendez-vous 8:15, 21 min de route, 2 à pied, 3 min d\'avance → 7:49, à la porte 8:12', () => {
  assert.equal(atDoor(at(8, 15)), at(8, 12));
  assert.equal(departAt(at(8, 15), 21 * 60, 2 * 60), at(7, 49));
});

test('departAt : arrondi à la minute inférieure, jamais plus tard', () => {
  assert.equal(departAt(at(8, 15), 21 * 60 + 20, 2 * 60), at(7, 48));
  assert.equal(departAt(at(8, 15), 21 * 60, 2 * 60, 0), at(7, 52));
});

test('remindAt : 10 min avant, rien si c\'est déjà passé', () => {
  assert.equal(remindAt(at(7, 49), at(7, 0)), at(7, 39));
  assert.equal(remindAt(at(7, 49), at(7, 45)), null);
  assert.equal(remindAt(at(7, 49), at(7, 39)), null);
});

test('candidate : une adresse, à venir dans les 12 h, pas déjà sur place', () => {
  const rdv = { start: at(8, 15), place: bureau };
  assert.equal(candidate(rdv, gare, at(7, 0)), true);
  assert.equal(candidate({ ...rdv, place: null }, gare, at(7, 0)), false, 'sans adresse');
  assert.equal(candidate(rdv, gare, at(8, 20)), false, 'déjà commencé');
  assert.equal(candidate(rdv, gare, at(19, 0, 13)), false, 'plus de 12 h avant');
  assert.equal(candidate(rdv, { lat: bureau.lat + SUR_PLACE_M / 2 / 111_000, lon: bureau.lon }, at(7, 0)), false, 'sur place');
  assert.equal(candidate(rdv, null, at(7, 0)), true, 'position inconnue : on propose');
});

test('nextRdv : le plus proche dans le temps parmi les candidats', () => {
  const rdvs = [
    { id: 'coiffeur', start: at(17, 45), place: gare },
    { id: 'bureau', start: at(8, 15), place: bureau },
    { id: 'appel', start: at(7, 30), place: null },
  ];
  assert.equal(nextRdv(rdvs, { lat: 49.26, lon: 4.03 }, at(7, 0))?.id, 'bureau');
  assert.equal(nextRdv([], gare, at(7, 0)), null);
});

test('worthReminding : pas de rappel sous 5 min de trajet', () => {
  assert.equal(worthReminding(4 * 60, 30), false);
  assert.equal(worthReminding(4 * 60, 60), true);
});

test('earlier : seulement avec une raison et au moins 5 min d\'écart', () => {
  assert.equal(earlier(at(7, 49), at(7, 40), 'Route fermée à Tinqueux'), 9);
  assert.equal(earlier(at(7, 49), at(7, 40), null), null, 'sans raison connue');
  assert.equal(earlier(at(7, 49), at(7, 46), 'Pluie forte'), null, '3 min : pas de quoi prévenir');
  assert.equal(earlier(at(7, 49), at(7, 55), 'Pluie forte'), null, 'plus tard, pas plus tôt');
});

test('repeated : au 3e trajet vers le même lieu en 14 jours', () => {
  const now = at(7, 50);
  const lundi = (d: number) => ({ at: at(7, 50, d), place: bureau });
  assert.equal(repeated([lundi(7)], bureau, now), false, '2e trajet');
  assert.equal(repeated([lundi(7), lundi(10)], bureau, now), true, '3e trajet');
  assert.equal(repeated([lundi(7), { at: at(7, 50, 10), place: gare }], bureau, now), false, 'autre lieu');
  assert.equal(repeated([{ at: now - 15 * 86_400_000, place: bureau }, lundi(7)], bureau, now), false, 'trop ancien');
  assert.equal(repeated([lundi(7), { at: now + MIN, place: bureau }], bureau, now), false, 'futur ignoré');
});

test('pushTrajet : garde 14 jours, le plus récent à la fin', () => {
  const vieux = { at: at(7, 50) - 15 * 86_400_000, place: bureau };
  const h = pushTrajet([vieux, { at: at(7, 50, 7), place: bureau }], { at: at(7, 50), place: bureau });
  assert.deepEqual(h.map((t) => new Date(t.at).getUTCDate()), [7, 14]);
});

test('habitude : « chaque lundi » si tous les trajets tombent le même jour', () => {
  const now = at(7, 50);
  assert.equal(habitude([{ at: now - 7 * 86_400_000, place: bureau }, { at: now - 14 * 86_400_000, place: bureau }], bureau, now), 'chaque lundi');
  assert.equal(habitude([{ at: now - 7 * 86_400_000, place: bureau }, { at: now - 86_400_000, place: bureau }], bureau, now), 'souvent');
});

test('adresseUtile : une adresse, pas un lien de visio ni un numéro', () => {
  assert.equal(adresseUtile('12 rue de Vesle, 51100 Reims'), true);
  assert.equal(adresseUtile('Opéraims, Reims'), true);
  for (const l of ['', null, 'https://teams.microsoft.com/l/meetup', 'Réunion Microsoft Teams', 'Zoom', 'meet.google.com/abc', '06 12 34 56 78', 'Par téléphone'])
    assert.equal(adresseUtile(l), false, String(l));
});

test('ecarter : ajoute le rendez-vous, oublie ceux qui sont passés', () => {
  const now = at(7, 0);
  const passe = { id: 'a@b', start: at(6, 0) };
  const r = { id: 'x', start: at(8, 15) };
  assert.deepEqual(ecarter([rdvKey(passe)], rdvKey(r), now), [rdvKey(r)]);
  assert.deepEqual(ecarter([rdvKey(r)], `y@${at(9, 0)}`, now), [rdvKey(r), `y@${at(9, 0)}`]);
  assert.deepEqual(ecarter([rdvKey(r)], rdvKey(r), now), [rdvKey(r)], 'pas de doublon');
});

// Tracé nord-sud de ~1,1 km.
const trace: [number, number][] = [
  [4.118, 49.29],
  [4.118, 49.295],
  [4.118, 49.3],
];
const rue = (name: string, lon: number, extra = {}) => ({
  name,
  active: true,
  periodic: false,
  from: null,
  to: null,
  lines: [[[lon - 0.001, 49.295] as [number, number], [lon + 0.001, 49.295] as [number, number]]],
  ...extra,
});

test('fermetureSurTrajet : une rue fermée qui coupe le tracé à l\'heure du départ', () => {
  const t = at(7, 40);
  assert.equal(fermetureSurTrajet(trace, [rue('Rue de Reims', 4.118)], [], t), 'Rue de Reims : route fermée');
  assert.equal(fermetureSurTrajet(trace, [rue('Ailleurs', 4.13)], [], t), null, 'à 900 m du tracé');
  assert.equal(fermetureSurTrajet(trace, [rue('Demain', 4.118, { from: new Date(at(8, 0, 15)).toISOString() })], [], t), null, 'pas encore');
  assert.equal(fermetureSurTrajet(trace, [rue('Finie', 4.118, { to: new Date(at(6, 0)).toISOString() })], [], t), null, 'terminée');
  assert.equal(fermetureSurTrajet(trace, [rue('Week-end', 4.118, { periodic: true, active: false })], [], t), null, 'créneau hors période');
});

test('fermetureSurTrajet : un signalement « route fermée » pas plus infirmé que confirmé', () => {
  const s = { kind: 'route_fermee', lat: 49.297, lon: 4.1181, confirmations: 1, denials: 1 };
  assert.equal(fermetureSurTrajet(trace, [], [s], at(7, 40)), 'Route fermée signalée sur ton trajet');
  assert.equal(fermetureSurTrajet(trace, [], [{ ...s, denials: 2 }], at(7, 40)), null);
  assert.equal(fermetureSurTrajet(trace, [], [{ ...s, kind: 'travaux' }], at(7, 40)), null);
});

test('alleger : un point tous les 50 m au moins, les extrémités gardées', () => {
  const dense = Array.from({ length: 101 }, (_, i) => [4.118, 49.29 + i * 0.0001] as [number, number]); // ~11 m entre points
  const a = alleger(dense);
  assert.deepEqual(a[0], dense[0]);
  assert.deepEqual(a.at(-1), dense.at(-1));
  assert.ok(a.length > 15 && a.length < 30, String(a.length));
});

test('jour : aujourd\'hui, demain, puis le jour court', () => {
  const now = new Date(2026, 11, 15, 9, 0).getTime();
  assert.equal(jour(new Date(2026, 11, 15, 20, 15).getTime(), now), "aujourd'hui");
  assert.equal(jour(new Date(2026, 11, 16, 0, 30).getTime(), now), 'demain');
  assert.equal(jour(new Date(2026, 11, 17, 20, 15).getTime(), now), 'jeu. 17');
});

test('quartSuivant : le quart d\'heure qui laisse une heure, sinon demain matin', () => {
  assert.deepEqual(quartSuivant(new Date(2026, 11, 15, 9, 5).getTime()), { j: 0, m: 10 * 60 + 15 });
  assert.deepEqual(quartSuivant(new Date(2026, 11, 15, 9, 0).getTime()), { j: 0, m: 10 * 60 });
  assert.deepEqual(quartSuivant(new Date(2026, 11, 15, 3, 0).getTime()), { j: 0, m: 6 * 60 }, 'la nuit : 6 h');
  assert.deepEqual(quartSuivant(new Date(2026, 11, 15, 23, 30).getTime()), { j: 1, m: 6 * 60 }, 'trop tard : demain');
});

test('prevusAVenir : les trajets passés partent, le plus proche d\'abord', () => {
  const p = (id: string, porte: number) => ({ id, place: { id, label: id, name: id, detail: '', lat: 0, lon: 0 }, porte });
  const now = at(12, 0);
  assert.deepEqual(prevusAVenir([p('b', at(20, 15)), p('a', at(9, 0)), p('c', at(18, 0))], now).map((x) => x.id), ['c', 'b']);
});
