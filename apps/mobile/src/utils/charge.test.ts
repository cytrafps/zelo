import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allOutOfOrder, outOfOrderSuffix } from './charge.ts';

test('allOutOfOrder : en panne seulement si tous les points le sont', () => {
  assert.equal(allOutOfOrder({ total: 2, available: 0, outOfOrder: 2 }), true);
  assert.equal(allOutOfOrder({ total: 2, available: 0, outOfOrder: 0 }), false); // pleine
  assert.equal(allOutOfOrder({ total: 2, available: 0, outOfOrder: 1 }), false);
  assert.equal(allOutOfOrder({ total: 2, available: null, outOfOrder: null }), false); // pas d'état
  assert.equal(allOutOfOrder({ total: 2, available: 0 }), false); // ancienne API
});

test('outOfOrderSuffix', () => {
  assert.equal(outOfOrderSuffix({ total: 4, available: 0, outOfOrder: 1 }), ' · 1 en panne');
  assert.equal(outOfOrderSuffix({ total: 4, available: 3, outOfOrder: 0 }), '');
  assert.equal(outOfOrderSuffix({ total: 2, available: 0, outOfOrder: 2 }), '');
});
