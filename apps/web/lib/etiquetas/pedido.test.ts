import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerPedido, MAX_ETIQUETAS, pedidoVazio } from './pedido.ts';

const A = '0b7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f';
const B = '1c8a6d2f-0b2e-4d3c-9f4a-2b3c4d5e6f70';

test('lê aparelhos, produtos com quantidade, entrada e formato', () => {
  const p = lerPedido({ a: [A, A, 'lixo'], [`p_${B}`]: '3', entrada: '12', formato: 'termica' });
  assert.deepEqual(p, { aparelhos: [A], produtos: [{ id: B, quantidade: 3 }], entrada: 12, formato: 'termica' });
});

test('ignora valores inválidos e usa A4 por padrão', () => {
  const p = lerPedido({ [`p_${B}`]: '0', 'p_xx': '2', entrada: '-1', formato: 'outro' });
  assert.deepEqual(p, { aparelhos: [], produtos: [], entrada: null, formato: 'a4' });
  assert.ok(pedidoVazio(p));
});

test(`limita o total a ${MAX_ETIQUETAS} etiquetas`, () => {
  const p = lerPedido({ a: A, [`p_${B}`]: '5000' });
  assert.equal(p.aparelhos.length + (p.produtos[0]?.quantidade ?? 0), MAX_ETIQUETAS);
});
