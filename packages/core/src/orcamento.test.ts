import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerItemOrcamento, lerServico, situacaoOrcamento, totalOrcamento } from './orcamento.ts';
import { ErroDominio } from './erros.ts';

const codigo = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;

test('total do orçamento em centavos: quantidade vezes preço', () => {
  assert.equal(totalOrcamento([]), 0);
  assert.equal(totalOrcamento([
    { tipo: 'servico', quantidade: 1, precoUnitario: 15000 },
    { tipo: 'peca', quantidade: 2, precoUnitario: 4990 },
  ]), 24980);
  assert.throws(() => totalOrcamento([{ tipo: 'peca', quantidade: 1, precoUnitario: 10.5 }]), codigo('DINHEIRO_INVALIDO'));
});

test('item do orçamento: quantidade 1 a 99 e preço obrigatório', () => {
  assert.deepEqual(lerItemOrcamento({ tipo: 'peca', quantidade: '', preco: '89,90' }), { tipo: 'peca', quantidade: 1, precoUnitario: 8990 });
  assert.deepEqual(lerItemOrcamento({ tipo: 'servico', quantidade: '2', preco: 'R$ 1.200' }), { tipo: 'servico', quantidade: 2, precoUnitario: 120000 });
  assert.equal(lerItemOrcamento({ tipo: 'servico', quantidade: '1', preco: '0' }).precoUnitario, 0);
  assert.throws(() => lerItemOrcamento({ tipo: 'peca', quantidade: '0', preco: '1' }), codigo('QUANTIDADE_INVALIDA'));
  assert.throws(() => lerItemOrcamento({ tipo: 'peca', quantidade: '1,5', preco: '1' }), codigo('QUANTIDADE_INVALIDA'));
  assert.throws(() => lerItemOrcamento({ tipo: 'peca', quantidade: '100', preco: '1' }), codigo('QUANTIDADE_INVALIDA'));
  assert.throws(() => lerItemOrcamento({ tipo: 'peca', quantidade: '1', preco: '' }), codigo('PRECO_OBRIGATORIO'));
  assert.throws(() => lerItemOrcamento({ tipo: 'peca', quantidade: '1', preco: '-5' }), codigo('PRECO_INVALIDO'));
  assert.throws(() => lerItemOrcamento({ tipo: 'outro', quantidade: '1', preco: '5' }), codigo('ITEM_OS_TIPO'));
});

test('serviço do cadastro: nome limpo e preço opcional', () => {
  assert.deepEqual(lerServico({ nome: '  Troca   de tela ', preco: '350' }), { nome: 'Troca de tela', preco: 35000 });
  assert.deepEqual(lerServico({ nome: 'Diagnóstico', preco: '' }), { nome: 'Diagnóstico', preco: null });
  assert.throws(() => lerServico({ nome: 'x', preco: '' }), codigo('SERVICO_NOME'));
});

test('situação do orçamento pelas datas', () => {
  assert.equal(situacaoOrcamento({ enviadoEm: null, aprovadoEm: null, recusadoEm: null }), 'rascunho');
  assert.equal(situacaoOrcamento({ enviadoEm: 'x', aprovadoEm: null, recusadoEm: null }), 'enviado');
  assert.equal(situacaoOrcamento({ enviadoEm: 'x', aprovadoEm: 'y', recusadoEm: null }), 'aprovado');
  assert.equal(situacaoOrcamento({ enviadoEm: 'x', aprovadoEm: null, recusadoEm: 'y' }), 'recusado');
});
