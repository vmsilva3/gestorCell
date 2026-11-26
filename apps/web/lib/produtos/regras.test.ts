import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarProduto } from './regras.ts';

test('produto válido: nome limpo, código em maiúsculas, preço e mínimo', () => {
  const r = validarProduto({ nome: '  Película   3D ', categoria: 'acessorio', codigoBarras: ' pel-3d-ip13 ', preco: '29,90', estoqueMinimo: '5' });
  assert.deepEqual(r.erros, {});
  assert.deepEqual(r.dados, { nome: 'Película 3D', categoria: 'acessorio', codigoBarras: 'PEL-3D-IP13', preco: 2990, estoqueMinimo: 5 });
});

test('campos opcionais vazios e categoria desconhecida', () => {
  const r = validarProduto({ nome: 'Tela iPhone 11', categoria: 'xx', codigoBarras: '', preco: '', estoqueMinimo: '' });
  assert.deepEqual(r.erros, {});
  assert.deepEqual(r.dados, { nome: 'Tela iPhone 11', categoria: 'acessorio', codigoBarras: null, preco: null, estoqueMinimo: 0 });
});

test('erros por campo', () => {
  const r = validarProduto({ nome: '', categoria: 'peca', codigoBarras: '12', preco: 'abc', estoqueMinimo: '-1' });
  assert.deepEqual(Object.keys(r.erros).sort(), ['codigoBarras', 'estoqueMinimo', 'nome', 'preco']);
});
