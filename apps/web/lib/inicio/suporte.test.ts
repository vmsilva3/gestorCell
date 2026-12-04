import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkSuporte } from './suporte.ts';

test('suporte: só com número de DDD + 8 ou 9 dígitos; mensagem com o nome da loja', () => {
  assert.equal(linkSuporte(undefined, 'Loja'), null);
  assert.equal(linkSuporte('', 'Loja'), null);
  assert.equal(linkSuporte('(11) 98765-4321', 'Loja'), null);
  assert.equal(linkSuporte('5511987654321', 'Loja'), null);
  const l = linkSuporte('11987654321', 'Loja Centro');
  assert.match(l!, /^https:\/\/wa\.me\/5511987654321\?text=/);
  assert.match(decodeURIComponent(l!), /loja Loja Centro/);
});
