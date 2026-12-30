import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { effacerTout, PREFIXE, type Effaceur } from './effacer.ts';

function telephone(cles: string[]) {
  const store = new Map(cles.map((k) => [k, 'x']));
  const fait: string[] = [];
  const e: Effaceur = {
    cles: () => [...store.keys()],
    retirer: (k) => void store.delete(k),
    arreterGuidage: async () => void fait.push('guidage'),
    annulerNotifications: async () => void fait.push('notifications'),
    oublierVoiture: () => void fait.push('voiture'),
    supprimerCartes: async () => void fait.push('cartes'),
    oublierAppareil: () => void fait.push('appareil'),
  };
  return { store, fait, e };
}

test('aucune clé zelo.* ne survit', async () => {
  const { store, e } = telephone([
    'zelo.voiture',
    'zelo.stationnement',
    'zelo.zones',
    'zelo.recents',
    'zelo.lieux',
    'zelo.appareil',
    'zelo.vehicule.profil',
    'zelo.premier-lancement',
    'zelo.signalements-en-attente',
    'autre.cle',
  ]);
  assert.equal(await effacerTout(e), 9);
  assert.deepEqual([...store.keys()].filter((k) => k.startsWith(PREFIXE)), []);
  // Une clé qui n'est pas à Zelo (bibliothèque) n'est pas touchée.
  assert.ok(store.has('autre.cle'));
});

test('guidage, alertes, voiture et identifiant sont aussi oubliés', async () => {
  const { fait, e } = telephone(['zelo.voiture']);
  await effacerTout(e);
  assert.deepEqual(fait.sort(), ['appareil', 'cartes', 'guidage', 'notifications', 'voiture']);
});

test('un échec du guidage ou des notifications n’empêche pas l’effacement', async () => {
  const { store, e } = telephone(['zelo.voiture', 'zelo.recents']);
  e.arreterGuidage = async () => {
    throw new Error('tâche inconnue');
  };
  e.annulerNotifications = async () => {
    throw new Error('refusé');
  };
  e.oublierVoiture = () => {
    throw new Error('module absent');
  };
  assert.equal(await effacerTout(e), 2);
  assert.equal(store.size, 0);
});

test('toute clé gardée sur le téléphone porte le préfixe, sinon « Tout effacer » l’oublie', () => {
  const racine = fileURLToPath(new URL('..', import.meta.url));
  // Clés passées en littéral au stockage, ou rangées dans une constante CLE_….
  const appels = /(?:(?:useStored(?:<[^>]*>)?|getItemSync|setItemSync|removeItemSync|readStored(?:<[^>]*>)?)\(\s*|\bCLE_[A-Z_]+ = )'([^']+)'/g;
  const hors: string[] = [];
  for (const f of readdirSync(racine, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(f) || f.endsWith('.test.ts')) continue;
    for (const [, cle] of readFileSync(join(racine, f), 'utf8').matchAll(appels)) if (!cle.startsWith(PREFIXE)) hors.push(`${f}: ${cle}`);
  }
  assert.deepEqual(hors, []);
});
