import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarImei } from '@gestorcell/core';
import { APARELHOS_EXEMPLO, imeiDeExemplo, PRODUTOS_EXEMPLO } from './dados.ts';

test('IMEIs de exemplo são válidos (Luhn), começam com 00 e não se repetem', () => {
  const imeis = APARELHOS_EXEMPLO.map((_, n) => imeiDeExemplo(n + 1));
  for (const i of imeis) {
    assert.match(i, /^00\d{13}$/);
    assert.equal(validarImei(i).ok, true);
  }
  assert.equal(new Set(imeis).size, imeis.length);
});

test('produtos de exemplo dizem que são exemplo no nome', () => {
  for (const p of PRODUTOS_EXEMPLO) assert.match(p.nome, /\(exemplo\)$/);
});
