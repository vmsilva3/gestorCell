import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarProduto } from './regras.ts';

test('produto válido: nome limpo, código em maiúsculas, preço e mínimo', () => {
  const r = validarProduto({ nome: '  Película   3D ', categoria: 'acessorio', codigoBarras: ' pel-3d-ip13 ', preco: '29,90', estoqueMinimo: '5' });
  assert.deepEqual(r.erros, {});
  assert.deepEqual(r.dados, { nome: 'Película 3D', categoria: 'acessorio', codigoBarras: 'PEL-3D-IP13', preco: 2990, estoqueMinimo: 5, grupo: null });
});

test('campos opcionais vazios e categoria desconhecida', () => {
  const r = validarProduto({ nome: 'Tela iPhone 11', categoria: 'xx', codigoBarras: '', preco: '', estoqueMinimo: '' });
  assert.deepEqual(r.erros, {});
  assert.deepEqual(r.dados, { nome: 'Tela iPhone 11', categoria: 'acessorio', codigoBarras: null, preco: null, estoqueMinimo: 0, grupo: null });
});

test('erros por campo', () => {
  const r = validarProduto({ nome: '', categoria: 'peca', codigoBarras: '12', preco: 'abc', estoqueMinimo: '-1' });
  assert.deepEqual(Object.keys(r.erros).sort(), ['codigoBarras', 'estoqueMinimo', 'nome', 'preco']);
});

test('outro produto com categoria da loja: espaços tirados, até 40 letras', () => {
  const r = validarProduto({ nome: 'Caixa de som', categoria: 'outro', grupo: '  Fones e caixas de som ', codigoBarras: '', preco: '', estoqueMinimo: '' });
  assert.deepEqual(r.erros, {});
  assert.equal(r.dados?.categoria, 'outro');
  assert.equal(r.dados?.grupo, 'Fones e caixas de som');
  assert.equal(validarProduto({ nome: 'X', categoria: 'outro', grupo: '   ', codigoBarras: '', preco: '', estoqueMinimo: '' }).dados?.grupo, null);
  assert.equal(validarProduto({ nome: 'X', categoria: 'outro', grupo: 'x'.repeat(41), codigoBarras: '', preco: '', estoqueMinimo: '' }).erros.grupo, 'A categoria tem no máximo 40 letras.');
});
