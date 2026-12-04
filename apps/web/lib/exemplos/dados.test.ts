import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarImei } from '@gestorcell/core';
import { APARELHOS_EXEMPLO, CLIENTES_EXEMPLO, imeiDeExemplo, PRODUTOS_EXEMPLO } from './dados.ts';
import { LISTAS_PADRAO } from '@gestorcell/core';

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

test('clientes de exemplo dizem que são exemplo no nome e vêm com origem da lista padrão', () => {
  for (const c of CLIENTES_EXEMPLO) {
    assert.match(c.nome, /\(exemplo\)$/);
    assert.ok(LISTAS_PADRAO.origem_cliente.includes(c.origem), c.origem);
  }
});
