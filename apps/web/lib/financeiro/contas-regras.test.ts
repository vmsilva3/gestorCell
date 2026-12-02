import { test } from 'node:test';
import assert from 'node:assert/strict';
import { descricaoConta, lerAba, origemConta } from './contas-regras.ts';

test('aba vem do endereço; o padrão é a pagar (o Início usa ?tipo=pagar)', () => {
  assert.equal(lerAba('receber'), 'receber');
  assert.equal(lerAba('crediario'), 'crediario');
  assert.equal(lerAba(undefined), 'pagar');
  assert.equal(lerAba('outra'), 'pagar');
});

test('origem no lugar da forma', () => {
  assert.equal(origemConta({ origem: 'venda' }, 'receber'), 'Venda no cartão');
  assert.equal(origemConta({ origem: 'venda' }, 'crediario'), 'Crediário');
  assert.equal(origemConta({ origem: 'migracao' }, 'crediario'), 'Sistema anterior');
  assert.equal(origemConta({ origem: 'entrada' }, 'pagar'), 'Entrada de aparelhos');
});

test('descrição do crediário como no protótipo', () => {
  assert.equal(descricaoConta({ descricao: 'Venda VD 000001 · Crediário 2/5', pessoa: 'Lucas Martins', parcela: 2, parcelas: 5 }, 'crediario'), 'Lucas Martins · parcela 2 de 5');
  assert.equal(descricaoConta({ descricao: 'iPhone 8 · parcela 3', pessoa: 'Rita', parcela: null, parcelas: null }, 'crediario'), 'Rita · parcela 3');
  assert.equal(descricaoConta({ descricao: 'Aluguel', pessoa: null, parcela: null, parcelas: null }, 'pagar'), 'Aluguel');
});
