/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chercher, critair, formatMetres, ligneHauteur, MODELES, passeSous, periode, plusHaute } from './vehicules.ts';

test('chercher ignore accents, casse et ordre des mots', () => {
  assert.deepEqual(chercher('polo').map((m) => m.id), ['volkswagen-polo']);
  assert.deepEqual(chercher('TRAFIC h2').map((m) => m.id), ['renault-trafic-l2h2']);
  assert.equal(chercher('peugeot 208')[0]?.id, 'peugeot-208');
  assert.equal(chercher('zoe').length, 0);
});

test('la Polo change de cotes selon la génération (RDW)', () => {
  const polo = MODELES.find((m) => m.id === 'volkswagen-polo')!;
  assert.deepEqual(polo.generations.map(periode), ['2009 à 2017', '2017 à 2021', '2022 et après']);
  assert.deepEqual(polo.generations.map((g) => g.hauteur), [1.46, 1.43, 1.44]);
  // Avant le choix de l'année : la plus haute, jamais une hauteur trop basse.
  assert.equal(plusHaute(polo).de, 2009);
  const clio = MODELES.find((m) => m.id === 'renault-clio')!;
  assert.equal(plusHaute(clio), clio.generations.at(-1));
});

test("Crit'Air selon carburant et année", () => {
  assert.equal(critair('electrique', 2020), 0);
  assert.equal(critair('essence', 2016), 1);
  assert.equal(critair('hybride', 2022), 1);
  assert.equal(critair('essence', 2008), 2);
  assert.equal(critair('diesel', 2015), 2);
  assert.equal(critair('diesel', 2004), 4);
  assert.equal(critair('diesel', 1998), 5);
  assert.equal(critair('essence', 1990), null);
});

test('hauteur : marge de 5 cm, et jamais de supposition sans véhicule', () => {
  assert.equal(passeSous({ hauteur: 1.44 }, 1.9), true);
  assert.equal(passeSous({ hauteur: 1.85 }, 1.9), true);
  assert.equal(passeSous({ hauteur: 1.86 }, 1.9), false);
  assert.equal(passeSous({ hauteur: 2.48 }, 2.1), false);
  assert.equal(passeSous(null, 1.9), null);
});

test('format des hauteurs à la française', () => {
  assert.equal(formatMetres(1.4), '1,40 m');
  assert.equal(formatMetres(2.48), '2,48 m');
});

test('ligneHauteur : la limite seule sans véhicule, sinon le verdict avec la marge de 5 cm', () => {
  assert.deepEqual(ligneHauteur(null, 1.9), { valeur: '1,90 m', bas: false });
  assert.deepEqual(ligneHauteur({ hauteur: 1.46 }, 1.9), { valeur: '1,90 m · ta voiture passe', bas: false });
  assert.deepEqual(ligneHauteur({ hauteur: 2.15 }, 1.9), { valeur: 'Trop bas · 1,90 m', bas: true });
  // Pile à la marge : passe. Un centimètre de plus : trop bas.
  assert.equal(ligneHauteur({ hauteur: 1.85 }, 1.9).bas, false);
  assert.equal(ligneHauteur({ hauteur: 1.86 }, 1.9).bas, true);
});
