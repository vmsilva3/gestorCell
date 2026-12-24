import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinoDaSaida } from './saida.ts';

const vender = 'https://loja.example/vender';

test('destinoDaSaida: outra tela, ou o Vender com outra venda, é saída', () => {
  assert.equal(destinoDaSaida('/estoque', vender), '/estoque');
  assert.equal(destinoDaSaida('https://loja.example/vendas/1?nova=1#recibo', vender), '/vendas/1?nova=1#recibo');
  assert.equal(destinoDaSaida('/vender?espera=abc', vender), '/vender?espera=abc');
  assert.equal(destinoDaSaida('/vender', `${vender}?espera=abc`), '/vender');
});

test('destinoDaSaida: a mesma tela, só o #, outro site e endereço inválido não são', () => {
  assert.equal(destinoDaSaida('/vender', vender), null);
  assert.equal(destinoDaSaida('#conteudo', vender), null);
  assert.equal(destinoDaSaida('https://wa.me/55', vender), null);
  assert.equal(destinoDaSaida('tel:123', vender), null);
  assert.equal(destinoDaSaida('http://[', vender), null);
});
