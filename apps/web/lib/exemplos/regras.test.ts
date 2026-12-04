import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisoVendasDeTeste, listaComE, resumoExemplos, totalExemplos } from './regras.ts';

test('resumo diz só o que a loja tem, no singular ou plural', () => {
  assert.equal(resumoExemplos({ aparelhos: 4, produtos: 4, clientes: 5 }), '4 aparelhos, 4 acessórios e 5 clientes de exemplo');
  assert.equal(resumoExemplos({ aparelhos: 1, produtos: 0, clientes: 1 }), '1 aparelho e 1 cliente de exemplo');
  assert.equal(resumoExemplos({ aparelhos: 0, produtos: 0, clientes: 0 }), 'Nenhum dado de exemplo');
  assert.equal(totalExemplos({ aparelhos: 4, produtos: 4, clientes: 5 }), 13);
});

test('lista com "e" no fim', () => {
  assert.deepEqual([[], ['Apple'], ['Apple', 'Samsung'], ['Apple', 'Samsung', 'Motorola']].map(listaComE), ['', 'Apple', 'Apple e Samsung', 'Apple, Samsung e Motorola']);
});

test('aviso das vendas de teste só quando existem', () => {
  assert.equal(avisoVendasDeTeste(0), null);
  assert.match(avisoVendasDeTeste(1)!, /^A venda de teste com item de exemplo continua .*cancele em Vendas\.$/);
  assert.match(avisoVendasDeTeste(3)!, /^As 3 vendas de teste/);
});
