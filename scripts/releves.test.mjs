import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, wilson, officialFree, judge, analyse, summary } from './releves.mjs';

test('parseCsv lit les guillemets et les virgules dans une cellule', () => {
  const r = parseCsv('a,b\n"x, y","il dit ""ok"""\n');
  assert.deepEqual(r, [{ a: 'x, y', b: 'il dit "ok"' }]);
});

test('wilson : bornes connues et intervalle non vide même à 0 sur 10', () => {
  const [lo, hi] = wilson(0, 10);
  assert.equal(lo, 0);
  assert.ok(hi > 0.25 && hi < 0.32);
  const [a, b] = wilson(50, 100);
  assert.ok(a > 0.39 && b < 0.61);
});

const hist = [
  { station_id: 'S', id: 'p1', state: 'en_service', occupancy: 'libre', observed_at: '2027-01-10T08:00:00Z' },
  { station_id: 'S', id: 'p1', state: 'en_service', occupancy: 'occupe', observed_at: '2027-01-10T09:00:00Z' },
  { station_id: 'S', id: 'p2', state: 'hors_service', occupancy: 'inconnu', observed_at: '2027-01-10T07:00:00Z' },
];

test('officialFree prend le dernier état avant le passage, jamais après', () => {
  assert.deepEqual(officialFree(hist, 'S', Date.parse('2027-01-10T08:30:00Z')), { free: 1, known: 2 });
  assert.deepEqual(officialFree(hist, 'S', Date.parse('2027-01-10T09:30:00Z')), { free: 0, known: 2 });
  assert.deepEqual(officialFree(hist, 'S', Date.parse('2027-01-10T06:00:00Z')), { free: 0, known: 0 });
});

test('judge : libre annoncé, voiture garée sans câble = faux, bloquée', () => {
  assert.deepEqual(judge({ libres: 0, bloquees: 1, en_panne: 0 }, { free: 1, known: 2 }), { verdict: 'faux', why: 'bloquée par une voiture' });
  assert.deepEqual(judge({ libres: 1, bloquees: 0, en_panne: 0 }, { free: 2, known: 2 }), { verdict: 'juste' });
  assert.deepEqual(judge({ libres: 1, bloquees: 0, en_panne: 0 }, { free: 0, known: 2 }), { verdict: 'faux', why: 'annoncée pleine, en fait libre' });
  assert.deepEqual(judge({ libres: 1 }, { free: 0, known: 0 }), { verdict: 'inconnu' });
});

test('analyse puis summary donnent le tableau par opérateur', () => {
  const bornes = [{ n: '1', id_station: 'S', operateur: 'Op' }];
  const saisie = [
    { n: '1', date_heure: '2027-01-10T08:30:00Z', libres: '0', bloquees: '1', en_panne: '0' },
    { n: '1', date_heure: '2027-01-10T09:30:00Z', libres: '0', bloquees: '0', en_panne: '1' },
  ];
  const rows = analyse(saisie, bornes, hist);
  assert.deepEqual(rows.map((r) => r.verdict), ['faux', 'juste']);
  const md = summary(rows);
  assert.match(md, /\| Toutes \| 2 \| 1 \| 50 % \|/);
  assert.match(md, /\| bloquée par une voiture \| 1 \|/);
});

test('analyse refuse une borne inconnue ou une date illisible', () => {
  assert.throws(() => analyse([{ n: '9', date_heure: '2027-01-10T08:00:00Z' }], [], []), /absente/);
  assert.throws(() => analyse([{ n: '1', date_heure: 'hier' }], [{ n: '1', id_station: 'S' }], []), /illisible/);
});
