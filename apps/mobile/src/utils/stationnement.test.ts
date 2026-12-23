/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { afterPaid, formatHeure, freeAlert, holiday, inReims, isPaid, maxEnd, nextPaid, offertAlert, prixSurPlace, ticketAlert } from './stationnement.ts';

// Mercredi 9 décembre 2026, heure du téléphone.
const mer = (h: number, m = 0) => new Date(2026, 11, 9, h, m);

test('plages payantes', () => {
  assert.equal(isPaid(mer(8, 59)), false);
  assert.equal(isPaid(mer(9)), true);
  assert.equal(isPaid(mer(12)), false);
  assert.equal(isPaid(mer(13, 59)), false);
  assert.equal(isPaid(mer(14)), true);
  assert.equal(isPaid(mer(19)), false);
  assert.equal(isPaid(new Date(2026, 11, 13, 10)), false, 'dimanche');
  assert.equal(isPaid(new Date(2026, 11, 12, 10)), true, 'samedi');
  assert.equal(isPaid(new Date(2026, 11, 25, 10)), false, 'Noël');
});

test('fériés mobiles', () => {
  assert.equal(holiday(new Date(2027, 2, 29)), true, 'lundi de Pâques 2027');
  assert.equal(holiday(new Date(2027, 4, 6)), true, 'Ascension 2027');
  assert.equal(holiday(new Date(2027, 4, 17)), true, 'lundi de Pentecôte 2027');
  assert.equal(holiday(new Date(2027, 2, 30)), false);
});

test('la gratuité de midi ne compte pas dans la durée', () => {
  assert.deepEqual(afterPaid(mer(11, 30), 60), mer(14, 30));
  assert.deepEqual(nextPaid(mer(12, 40)), mer(14));
  assert.deepEqual(nextPaid(new Date(2026, 11, 12, 19, 30)), new Date(2026, 11, 14, 9), 'samedi soir → lundi');
});

test('durée maximale', () => {
  assert.deepEqual(maxEnd(mer(14, 30), 'orange'), mer(16, 45));
  assert.deepEqual(maxEnd(mer(14, 30), 'verte'), new Date(2026, 11, 10, 9, 45), 'reprend le lendemain à 9 h');
});

test('alerte du ticket', () => {
  assert.deepEqual(ticketAlert(mer(14, 30), mer(15, 45), 'orange'), { at: mer(15, 35), cause: 'ticket', end: mer(15, 45) });
  assert.deepEqual(ticketAlert(mer(14, 30), mer(17), 'orange'), { at: mer(16, 35), cause: 'max', end: mer(16, 45) });
});

test('15 minutes offertes', () => {
  assert.deepEqual(offertAlert(mer(14, 30)), { at: mer(14, 35), cause: 'offert', end: mer(14, 45) });
  assert.deepEqual(offertAlert(mer(12, 50)), { at: mer(14, 5), cause: 'offert', end: mer(14, 15) }, 'garé à midi');
});

test('format et commune', () => {
  assert.equal(formatHeure(mer(9, 5)), '9 h 05');
  assert.equal(inReims({ lat: 49.2535, lon: 4.0337 }), true);
  assert.equal(inReims({ lat: 48.8566, lon: 2.3522 }), false);
});

test('fin de la pause de midi : prévenir à 13 h 50, échéance 14 h, sans parler de ticket', () => {
  assert.deepEqual(freeAlert(mer(12, 20)), { at: mer(13, 50), end: mer(14), cause: 'gratuit' });
  assert.deepEqual(freeAlert(mer(7, 45)).end, mer(9), 'avant 9 h');
});

test('prixSurPlace : la durée calculée par l\'API, gratuit sous les minutes offertes, sinon rien', () => {
  const erlon = { free: 30, prices: [{ minutes: 60, cents: 120 }, { minutes: 180, cents: 560 }], stays: [{ minutes: 150, cents: 460 }] };
  assert.equal(prixSurPlace(erlon, 150), 460);
  assert.equal(prixSurPlace(erlon, 180), 560);
  assert.equal(prixSurPlace(erlon, 30), 0);
  assert.equal(prixSurPlace(erlon, 240), null);
  // API plus ancienne, sans « stays » : seules les durées publiées.
  assert.equal(prixSurPlace({ free: 0, prices: [{ minutes: 60, cents: 200 }] }, 60), 200);
  assert.equal(prixSurPlace(null, 60), null);
});
