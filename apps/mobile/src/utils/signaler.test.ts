/// <reference types="node" />
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

import { DEFAUT, FICHE, SUB, TOP } from './signaler.ts';

const icone = (k: string) => existsSync(new URL(`../../assets/signaler/${k}.webp`, import.meta.url));

test('chaque tuile et chaque type proposé a son objet 3D', () => {
  const kinds = [...TOP, ...Object.values(SUB).flat(), ...FICHE];
  assert.deepEqual(kinds.filter((k) => !icone(k)), []);
});

test('le type général d\'une tuile à second niveau est l\'un de ses choix, ou la tuile elle-même', () => {
  for (const [t, sub] of Object.entries(SUB)) {
    const d = DEFAUT[t as keyof typeof DEFAUT];
    assert.ok(d === t || sub!.includes(d), `${t} → ${d}`);
  }
});

test('aucun mot de contrôle dans les types proposés (R413-15, ADR 0027)', () => {
  const kinds = [...TOP, ...Object.values(SUB).flat(), ...FICHE].join(' ');
  assert.doesNotMatch(kinds, /radar|police|controle|contrôle/);
});
