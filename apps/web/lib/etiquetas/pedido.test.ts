import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enderecoTeste, lerPedido, MAX_ETIQUETAS, pedidoVazio } from './pedido.ts';

const A = '0b7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f';
const B = '1c8a6d2f-0b2e-4d3c-9f4a-2b3c4d5e6f70';

test('lê aparelhos, produtos com quantidade, entrada e modelos', () => {
  const p = lerPedido({ a: [A, A, 'lixo'], [`p_${B}`]: '3', entrada: '12', modelo: A, modelo_p: 'x' });
  assert.deepEqual(p, { aparelhos: [A], produtos: [{ id: B, quantidade: 3 }], entrada: 12, modelo: A, modeloProduto: null, teste: null });
});

test('ignora valores inválidos', () => {
  const p = lerPedido({ [`p_${B}`]: '0', 'p_xx': '2', entrada: '-1' });
  assert.deepEqual(p, { aparelhos: [], produtos: [], entrada: null, modelo: null, modeloProduto: null, teste: null });
  assert.ok(pedidoVazio(p));
});

test(`limita o total a ${MAX_ETIQUETAS} etiquetas`, () => {
  const p = lerPedido({ a: A, [`p_${B}`]: '5000' });
  assert.equal(p.aparelhos.length + (p.produtos[0]?.quantidade ?? 0), MAX_ETIQUETAS);
});

test('imprimir teste: o endereço leva o modelo da tela e volta igual', () => {
  const m = { uso: 'aparelho' as const, tamanho: '60x40' as const, campos: ['modelo' as const, 'qr' as const], parcelas: 12 };
  const url = new URL(enderecoTeste(m), 'http://x');
  const params: Record<string, string | string[]> = {};
  for (const k of new Set(url.searchParams.keys())) params[k] = url.searchParams.getAll(k).length > 1 ? url.searchParams.getAll(k) : url.searchParams.get(k)!;
  const p = lerPedido(params);
  assert.deepEqual(p.teste, { nome: 'Teste', ...m, copias: 1 });
  assert.ok(!pedidoVazio(p));
  // modelo de teste inválido: não imprime nada
  assert.equal(lerPedido({ teste: '1', uso: 'aparelho', tamanho: '70x30', campos: 'qr' }).teste, null);
});
