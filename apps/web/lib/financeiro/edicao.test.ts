import { test } from 'node:test';
import assert from 'node:assert/strict';
import { descricaoBase, mudancasDaConta, type ContaGravada } from './edicao.ts';

const conta: ContaGravada = {
  descricao: 'Aluguel (2/12)', valor: 150000, vencimento: '2026-12-10', categoria: 'Aluguel', natureza: 'fixa',
  observacao: null, pessoa: 'Imobiliária Sol', pessoaId: 'p1', grupoId: 'g1', parcela: 2, parcelas: 12,
};
const igual = { descricao: 'Aluguel', valor: '1500,00', vencimento: '2026-12-10', categoria: 'Aluguel', natureza: 'fixa', observacao: '', pessoa: { id: '', nome: 'Imobiliária Sol' } };

test('salvar sem mexer não muda nada', () => {
  assert.deepEqual(mudancasDaConta(conta, igual), { mudancas: {}, pessoa: null });
  assert.deepEqual(mudancasDaConta(conta, {}), { mudancas: {}, pessoa: null });
});

test('só o que mudou vai para o banco', () => {
  assert.deepEqual(mudancasDaConta(conta, { ...igual, valor: '1.650,00', observacao: ' reajuste ' }).mudancas, { valor: 165000, observacao: 'reajuste' });
  assert.deepEqual(mudancasDaConta(conta, { ...igual, categoria: '', natureza: '' }).mudancas, { categoria: null, natureza: null });
  const outra = mudancasDaConta(conta, { ...igual, pessoa: { id: '', nome: '' } });
  assert.deepEqual(outra.pessoa, { id: '', nome: '' });
});

test('descrição de parcela é editada sem o "(2/12)"', () => {
  assert.equal(descricaoBase(conta), 'Aluguel');
  // conta importada não tem grupo: o texto da planilha fica como está
  assert.equal(descricaoBase({ ...conta, grupoId: null }), 'Aluguel (2/12)');
});

test('recusa valor, descrição e vencimento inválidos', () => {
  assert.throws(() => mudancasDaConta(conta, { valor: '' }), /Informe o valor/);
  assert.throws(() => mudancasDaConta(conta, { valor: '0' }), /maior que zero/);
  assert.throws(() => mudancasDaConta(conta, { descricao: 'a' }), /Descreva a conta/);
  assert.throws(() => mudancasDaConta(conta, { vencimento: '2026-02-30' }), /vencimento/);
  assert.throws(() => mudancasDaConta(conta, { vencimento: '' }), /vencimento/);
});
