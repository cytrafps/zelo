/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APPLIS, codeZone } from './paiement.ts';

test('codeZone : PayByPhone, un code visiteur par couleur (PDF de la Ville)', () => {
  assert.equal(codeZone('paybyphone', 'rouge'), '51101');
  assert.equal(codeZone('paybyphone', 'orange'), '51102');
  assert.equal(codeZone('paybyphone', 'verte'), '51103');
});

test('codeZone : EasyPark dépend du secteur, l\'horodateur n\'a pas de code', () => {
  assert.equal(codeZone('easypark', 'orange'), null);
  assert.equal(codeZone('horodateur', 'rouge'), null);
});

test('APPLIS : paquets Android des deux applis acceptées à Reims', () => {
  assert.equal(APPLIS.paybyphone.paquet, 'com.paybyphone');
  assert.equal(APPLIS.easypark.paquet, 'net.easypark.android');
});
