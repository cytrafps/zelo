/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { ajouterMois, echeance, formatJour, formatMois, ligneCT, lireJour, lireMois, rappels } = await import('./entretien.ts');

const nb = (s: string) => s.replace(/ | /g, ' ');
const iso = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const lundi = new Date(2026, 11, 14, 12);

test('ajouterMois reste dans le mois visé', () => {
  assert.equal(iso(ajouterMois(new Date(2026, 11, 31), 2)), '2027-2-28');
  assert.equal(iso(ajouterMois(new Date(2027, 11, 31), 2)), '2028-2-29');
  assert.equal(iso(ajouterMois(new Date(2028, 2, 15), -6)), '2027-9-15');
});

test('échéance : favorable 2 ans, contre-visite 2 mois, premier contrôle avant les 4 ans', () => {
  assert.deepEqual(echeance({}), null);
  const fav = echeance({ ct: { date: '2026-05-14', resultat: 'favorable' } });
  assert.ok(fav?.type === 'periodique' && iso(fav.fin) === '2028-5-14');
  const maj = echeance({ ct: { date: '2026-12-01', resultat: 'majeure' } });
  assert.ok(maj?.type === 'contre' && iso(maj.fin) === '2027-2-1' && maj.rouler);
  const crit = echeance({ ct: { date: '2026-12-01', resultat: 'critique' } });
  assert.ok(crit?.type === 'contre' && !crit.rouler);
  const neuve = echeance({ immat: '2024-03-15' });
  assert.ok(neuve?.type === 'premier' && iso(neuve.debut) === '2027-9-15' && iso(neuve.fin) === '2028-3-15');
});

test('lignes de la maquette', () => {
  assert.deepEqual(ligneCT({ ct: { date: '2026-05-14', resultat: 'favorable' } }), {
    titre: 'Contrôle technique',
    sous: 'Dernier le 14 mai 2026, favorable',
    valeur: 'Avant le 14 mai 2028',
    alerte: false,
  });
  const contre = ligneCT({ ct: { date: '2026-12-01', resultat: 'majeure' } })!;
  assert.equal(contre.valeur, 'Avant le 1er février 2027');
  assert.equal(contre.sous, 'Défaillance majeure le 1er décembre 2026. Circulation autorisée d’ici là.');
  assert.ok(contre.alerte);
  assert.equal(ligneCT({ immat: '2024-03-15' })!.valeur, 'Entre le 15 septembre 2027 et le 15 mars 2028');
  assert.equal(formatJour(new Date(2027, 1, 1)), '1er février 2027');
  assert.equal(formatMois('2027-03'), 'Mars 2027');
});

test('saisie : vraies dates seulement, pas dans le futur', () => {
  assert.equal(lireJour('14/05/2026', lundi), '2026-05-14');
  assert.equal(lireJour('1.12.2026', lundi), '2026-12-01');
  assert.equal(lireJour('14052026', lundi), '2026-05-14');
  assert.equal(lireJour('31/02/2026', lundi), null);
  assert.equal(lireJour('15/01/2027', lundi), null);
  assert.equal(lireJour('mai 2026', lundi), null);
  assert.equal(lireMois('3/2027'), '2027-03');
  assert.equal(lireMois('13/2027'), null);
  assert.equal(lireMois('032027'), '2027-03');
});

test('rappels : un mois avant (deux semaines pour une contre-visite), à 9 h, jamais dans le passé', () => {
  const e = { ct: { date: '2026-05-14', resultat: 'favorable' as const }, revision: { mois: '2027-03', km: 60000 }, rappel: true };
  const [ct, rev] = rappels(e, lundi);
  assert.equal(iso(ct!.at), '2028-4-14');
  assert.equal(ct!.at.getHours(), 9);
  assert.equal(ct!.title, 'Contrôle technique avant le 14 mai');
  assert.match(ct!.body, /135 €/);
  assert.equal(iso(rev!.at), '2027-2-1');
  assert.equal(rev!.title, 'Révision en mars 2027');
  assert.equal(nb(rev!.body), "Selon le carnet d’entretien, ou à 60 000 km.");
  const contre = rappels({ ct: { date: '2026-12-01', resultat: 'majeure' }, rappel: true }, lundi);
  assert.equal(iso(contre[0]!.at), '2027-1-18');
  assert.equal(contre[0]!.title, 'Contre-visite avant le 1er février');
  assert.deepEqual(rappels({ ...e, rappel: false }, lundi), []);
  // Échéance déjà trop proche : pas de rappel dans le passé.
  assert.deepEqual(rappels({ ct: { date: '2024-12-20', resultat: 'favorable' }, rappel: true }, lundi), []);
});
