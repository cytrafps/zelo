/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatHoraires, lireHoraires, ouvert } from './horaires.ts';

const N = '\u00a0';

test('horaires écrits en français', () => {
  assert.equal(formatHoraires('24/7'), `24${N}h/24`);
  assert.equal(formatHoraires('Mo-Fr 07:00-20:00'), `Lun.–ven. 7${N}h–20${N}h`);
  assert.equal(formatHoraires('Mo-Sa 08:30-19:00; Su 09:00-12:00'), `Lun.–sam. 8${N}h${N}30–19${N}h ; dim. 9${N}h–12${N}h`);
  assert.equal(formatHoraires('Mo,We 08:00-12:00,14:00-18:00'), `Lun., mer. 8${N}h–12${N}h, 14${N}h–18${N}h`);
  assert.equal(formatHoraires('00:00-24:00'), `24${N}h/24`);
  assert.equal(formatHoraires('Sa,Su 10:00-18:00'), `Sam., dim. 10${N}h–18${N}h`);
});

test('format inconnu : rien plutôt que le texte brut', () => {
  assert.equal(formatHoraires('Mo-Fr 07:00-20:00; PH off'), null);
  assert.equal(formatHoraires('sunrise-sunset'), null);
});

test('ouvert : jours, plages et passage de minuit', () => {
  const r = lireHoraires('Mo-Fr 22:00-06:00')!;
  assert.equal(ouvert(r, 1, 23 * 60), true, 'lundi 23 h');
  assert.equal(ouvert(r, 6, 5 * 60), true, 'samedi 5 h : commencé vendredi');
  assert.equal(ouvert(r, 0, 5 * 60), false, 'dimanche 5 h');
});
