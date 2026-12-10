/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { currentId, ROTATION_MS } from './device-id.ts';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const T = 1_765_000_000_000;
const fresh = () => B;

test('premier lancement : identifiant neuf, daté', () => {
  assert.deepEqual(currentId(null, T, fresh), { id: B, since: T, changed: true });
});

test('ancien format (identifiant seul) : gardé, l’horloge démarre', () => {
  assert.deepEqual(currentId(A, T, fresh), { id: A, since: T, changed: true });
});

test('gardé tant que les 30 jours ne sont pas passés, puis remplacé', () => {
  const raw = JSON.stringify({ id: A, since: T });
  assert.deepEqual(currentId(raw, T + ROTATION_MS - 1, fresh), { id: A, since: T, changed: false });
  assert.deepEqual(currentId(raw, T + ROTATION_MS, fresh), { id: B, since: T + ROTATION_MS, changed: true });
});

test('stockage abîmé ou date dans le futur : identifiant neuf', () => {
  assert.equal(currentId('{pas du json', T, fresh).id, B);
  assert.equal(currentId(JSON.stringify({ id: 'court', since: T }), T, fresh).id, B);
  assert.equal(currentId(JSON.stringify({ id: A, since: T + 1000 }), T, fresh).id, B);
});
