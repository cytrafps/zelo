/// <reference types="node" />
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

import { CASES, FICHE, PRECISER } from './signaler.ts';

const icone = (k: string) => existsSync(new URL(`../../assets/signaler/${k}.webp`, import.meta.url));
const repere = (k: string, x: number) => existsSync(new URL(`../../assets/map/signal-${k}@${x}x.png`, import.meta.url));
const tous = [...CASES, ...Object.values(PRECISER).flat(), ...Object.values(FICHE).flat()];

test('chaque case et chaque précision a son icône, et son repère sur la carte', () => {
  assert.deepEqual(tous.filter((k) => !icone(k)), []);
  // Une zone de danger n'a pas de repère (ADR 0027).
  assert.deepEqual(tous.filter((k) => k !== 'zone_danger' && !(repere(k, 2) && repere(k, 3))), []);
});

test('une précision part toujours d’une case, sans doublon', () => {
  for (const k of Object.keys(PRECISER)) assert.ok((CASES as readonly string[]).includes(k), k);
  assert.equal(new Set(tous).size, tous.length);
});

test('aucun mot de contrôle dans les types proposés (R413-15, ADR 0027)', () => {
  assert.doesNotMatch(tous.join(' '), /radar|police|controle|contrôle/);
});
