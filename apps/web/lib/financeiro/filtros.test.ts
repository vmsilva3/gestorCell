import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataDaConta, enderecoContaLancada, enderecoContas, filtroEscolhido, lerFiltrosContas, textoResumoContas } from './filtros.ts';

const hoje = '2026-12-23';

test('abre em vencidas + 30 dias; a busca procura em todas as datas; valor estranho vira o padrão', () => {
  assert.deepEqual(lerFiltrosContas({}), { aba: 'pagar', filtro: 'proximos', busca: '' });
  assert.deepEqual(lerFiltrosContas({ tipo: 'crediario', busca: '  luz\u0000  da loja ' }), { aba: 'crediario', filtro: 'todas', busca: 'luz da loja' });
  assert.equal(lerFiltrosContas({ busca: 'luz', filtro: 'vencidas' }).filtro, 'vencidas');
  for (const filtro of ['semana', 'abertas', 'toString', "'; drop"]) assert.equal(lerFiltrosContas({ filtro }).filtro, 'proximos');
  assert.equal(lerFiltrosContas({ tipo: ['receber', 'pagar'] }).aba, 'receber');
});

test('endereço: leva só o que não é padrão e volta igual', () => {
  assert.equal(enderecoContas({ aba: 'pagar', filtro: 'proximos', busca: '' }), '/financeiro?tipo=pagar');
  assert.equal(enderecoContas({ aba: 'receber', filtro: 'pagas', busca: '' }, { baixar: 'x' }), '/financeiro?tipo=receber&filtro=pagas&baixar=x');
  for (const filtro of ['proximos', 'vencidas', 'mes', 'todas', 'pagas'] as const) {
    for (const busca of ['', 'água & luz']) {
      const f = { aba: 'pagar', filtro, busca } as const;
      assert.deepEqual(lerFiltrosContas(Object.fromEntries(new URLSearchParams(enderecoContas(f).split('?')[1]))), f);
    }
  }
  assert.equal(filtroEscolhido({ filtro: 'proximos', busca: '' }), null);
});

test('conta lançada para depois dos 30 dias abre em Todas', () => {
  assert.equal(enderecoContaLancada('pagar', '2027-01-22', hoje), '/financeiro?tipo=pagar&criada=1');
  assert.equal(enderecoContaLancada('receber', '2027-01-23', hoje), '/financeiro?tipo=receber&filtro=todas&criada=1');
});

test('data com o ano só quando é de outro ano', () => {
  assert.equal(dataDaConta('2026-12-31', hoje), '31/12');
  assert.equal(dataDaConta('2027-01-10', hoje), '10/01/2027');
  assert.equal(dataDaConta('2025-12-23', hoje), '23/12/2025');
});

test('linha do resumo', () => {
  assert.equal(textoResumoContas(3, 'proximos', hoje), '3 contas até 22/01/2027');
  assert.equal(textoResumoContas(1, 'vencidas', hoje), '1 conta vencida');
  assert.equal(textoResumoContas(2, 'mes', hoje), '2 contas em aberto neste mês');
  assert.equal(textoResumoContas(1200, 'todas', hoje), '1.200 contas em aberto');
  assert.equal(textoResumoContas(2, 'pagas', hoje), '2 contas pagas');
  assert.equal(textoResumoContas(0, 'proximos', hoje), 'Nenhuma conta até 22/01/2027');
});
