/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { critair, critairDe, formatConso, formatMetres, libelleCritair, ligneHauteur, lireAnnee, lireK, passeSous, profilDe, type Fiche } from './vehicules.ts';

test('case K : forme de réception CE seulement, jamais une plaque ni un numéro de série', () => {
  assert.equal(lireK(' E1*2001/116*0510*25 '), 'e1*2001/116*0510*25');
  assert.equal(lireK('e4*2007/46*1293'), 'e4*2007/46*1293');
  assert.equal(lireK('AB-123-CD'), null);
  assert.equal(lireK('WVWZZZ6RZGY123456'), null);
});

test('case B : année de première immatriculation', () => {
  assert.equal(lireAnnee('14/03/2016'), 2016);
  assert.equal(lireAnnee('2016'), 2016);
  assert.equal(lireAnnee('14/03'), null);
  assert.equal(lireAnnee('01/01/2999'), null);
});

const POLO: Fiche = { marque: 'Volkswagen', modele: 'Polo', hauteur: 1.46, longueur: 3.97, energie: 'essence', euro: '6', consommation: 4.1, exact: true };

test('profil tiré de la fiche du registre', () => {
  const p = profilDe(POLO, 2016)!;
  assert.deepEqual([p.modele, p.nom, p.annee, p.hauteur, p.longueur, p.carburant, p.euro], ['carte-grise', 'Volkswagen Polo', 2016, 1.46, 3.97, 'essence', 6]);
  assert.equal(profilDe({ ...POLO, hauteur: undefined }, null), null);
  assert.equal(profilDe({ ...POLO, energie: 'gpl' }, null)!.carburant, 'essence');
});

test('Crit’Air exact d’après la norme Euro, sinon d’après l’année', () => {
  const p = (carburant: 'essence' | 'diesel' | 'hybride' | 'electrique', euro?: number, annee: number | null = null) => critairDe({ carburant, euro, annee });
  assert.equal(p('essence', 6), 1);
  assert.equal(p('essence', 4), 2);
  assert.equal(p('essence', 2), 3);
  assert.equal(p('diesel', 6), 2);
  assert.equal(p('diesel', 4), 3);
  assert.equal(p('diesel', 3), 4);
  assert.equal(p('diesel', 2), 5);
  assert.equal(p('electrique'), 0);
  assert.equal(p('hybride'), 1);
  // Diesel de 2010 en Euro 5 : l'année seule aurait donné 3.
  assert.equal(p('diesel', 5, 2010), 2);
  assert.equal(p('diesel', undefined, 2010), 3);
  assert.equal(p('essence'), null);
  assert.equal(critairDe({ carburant: 'essence', annee: null, fiche: { ...POLO, energie: 'gnv' } }), 1);
  assert.equal(libelleCritair(0), 'Crit’Air verte');
  assert.equal(libelleCritair(null), null);
});

test("Crit’Air selon carburant et année", () => {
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
  assert.equal(formatConso(4.1), '4,1 L/100 km');
});

test('ligneHauteur : la limite seule sans véhicule, sinon le verdict avec la marge de 5 cm', () => {
  assert.deepEqual(ligneHauteur(null, 1.9), { valeur: '1,90 m', bas: false });
  assert.deepEqual(ligneHauteur({ hauteur: 1.46 }, 1.9), { valeur: '1,90 m, compatible', bas: false });
  assert.deepEqual(ligneHauteur({ hauteur: 2.15 }, 1.9), { valeur: 'Trop bas, 1,90 m', bas: true });
  // Pile à la marge : passe. Un centimètre de plus : trop bas.
  assert.equal(ligneHauteur({ hauteur: 1.85 }, 1.9).bas, false);
  assert.equal(ligneHauteur({ hauteur: 1.86 }, 1.9).bas, true);
});
