/// <reference types="node" />
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

import { CASES, FICHE, PRECISER } from './signaler.ts';

const icone = (k: string) => existsSync(new URL(`../../assets/signaler/${k}.webp`, import.meta.url));
const tous = [...CASES, ...Object.values(PRECISER).flat(), ...Object.values(FICHE).flat()];

test('chaque case et chaque précision a son objet 3D', () => {
  assert.deepEqual(tous.filter((k) => !icone(k)), []);
});

test('une précision part toujours d’une case, sans doublon', () => {
  for (const k of Object.keys(PRECISER)) assert.ok((CASES as readonly string[]).includes(k), k);
  assert.equal(new Set(tous).size, tous.length);
});

test('aucun mot de contrôle dans les types proposés (R413-15, ADR 0027)', () => {
  assert.doesNotMatch(tous.join(' '), /radar|police|controle|contrôle/);
});
