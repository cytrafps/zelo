/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parkingLive, tripLive } from './live.ts';
import { formatHeure } from './stationnement.ts';

test('parkingLive : titre selon la cause, échéance en ms', () => {
  const end = '2026-12-13T14:30:00.000Z';
  const h = formatHeure(new Date(end));
  assert.deepEqual(parkingLive({ zone: null, cause: 'ticket', end }), { title: `Ticket jusqu’à ${h}`, text: 'Stationnement en voirie', endsAt: Date.parse(end) });
  assert.equal(parkingLive({ zone: null, cause: 'max', end }).title, `À déplacer avant ${h}`);
  assert.equal(parkingLive({ zone: null, cause: 'gratuit', end }).title, `Payant à partir de ${h}`);
  assert.equal(parkingLive({ zone: null, cause: 'offert', end }).title, `15 min offertes, jusqu’à ${h}`);
});

test('tripLive : distance dans la puce et en tête du titre, heure d’arrivée dans le texte', () => {
  const t = tripLive(300, 'Rue Hincmar', '20:06', 'Parking Erlon');
  assert.equal(t.chip, '300 m');
  assert.equal(t.title, '300 m, Rue Hincmar');
  assert.equal(t.text, 'Arrivée à 20:06, Parking Erlon');
  assert.equal(tripLive(1500, undefined, '20:06', undefined).text, 'Arrivée à 20:06');
});
