import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio, MAX_MUDAR_PRECOS } from '@gestorcell/core';
import { enderecoMudarPrecos, lerFiltros } from './filtros.ts';
import { avisoDaPrevia, lerMudancaDigitada, lerPedidoPrecos, montarPrevia, type AparelhoParaMudar } from './precos.ts';

const cod = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;
const ap = (nome: string, preco: number | null, custoTotal: number | null = null): AparelhoParaMudar =>
  ({ id: nome, nome, imei1: null, serial: nome, condicao: 'usado', preco, custoTotal });
const ID = '11111111-2222-4333-8444-555555555555';

test('lê o que foi digitado em reais, porcentagem e preço fixo', () => {
  assert.deepEqual(lerMudancaDigitada('baixar', 'reais', '1.100,50'), { tipo: 'baixar', unidade: 'reais', valor: 110050 });
  assert.deepEqual(lerMudancaDigitada('aumentar', 'percentual', '5%'), { tipo: 'aumentar', unidade: 'percentual', valor: 500 });
  assert.deepEqual(lerMudancaDigitada('fixo', 'percentual', '1999'), { tipo: 'fixo', valor: 199900 });
  assert.throws(() => lerMudancaDigitada('baixar', 'reais', ' '), cod('MUDANCA_VAZIA'));
  assert.throws(() => lerMudancaDigitada('baixar', 'reais', '-10'), cod('MUDANCA_VAZIA'));
  assert.throws(() => lerMudancaDigitada('baixar', 'percentual', '100'), cod('PERCENTUAL_ILEGIVEL'));
});

test('prévia: abaixo do custo primeiro, sem preço e iguais de fora', () => {
  const baixar = lerMudancaDigitada('baixar', 'reais', '100');
  const p = montarPrevia([ap('A', 259000, 200000), ap('B', 116000, 110000), ap('C', null, 5000)], baixar);
  assert.deepEqual(p.linhas.map((l) => [l.nome, l.novo, l.abaixoDoCusto]), [['B', 106000, true], ['A', 249000, false]]);
  assert.equal(p.abaixoDoCusto, 1);
  assert.equal(avisoDaPrevia(p), '1 sem preço fica de fora: use "Preço fixo" para dar preço.');
  const fixo = montarPrevia([ap('A', 100000), ap('C', null)], lerMudancaDigitada('fixo', 'reais', '1000'));
  assert.deepEqual(fixo.linhas.map((l) => l.nome), ['C']);
  assert.equal(avisoDaPrevia(fixo), '1 não muda de preço.');
});

test('igual ao custo não é abaixo; sem permissão de custo não há aviso', () => {
  const m = lerMudancaDigitada('baixar', 'reais', '100');
  assert.equal(montarPrevia([ap('A', 110000, 100000)], m).abaixoDoCusto, 0);
  assert.equal(montarPrevia([ap('A', 110000, null)], m).abaixoDoCusto, 0);
});

test('prévia recusa preço zerado, todos sem preço e nada a mudar', () => {
  const m = lerMudancaDigitada('baixar', 'reais', '100');
  assert.throws(() => montarPrevia([ap('A', 200000), ap('B', 10000)], m), cod('PRECO_INVALIDO'));
  assert.throws(() => montarPrevia([ap('A', null)], m), cod('NADA_MUDA'));
  assert.throws(() => montarPrevia([ap('A', 100000)], lerMudancaDigitada('fixo', 'reais', '1000')), cod('NADA_MUDA'));
});

test('o servidor confere o pedido que veio do navegador', () => {
  const mudanca = { tipo: 'baixar', unidade: 'reais', valor: 10000 };
  assert.deepEqual(lerPedidoPrecos({ itens: [{ id: ID, precoDe: null, lixo: 1 }], mudanca }), { itens: [{ id: ID, precoDe: null }], mudanca });
  const um = [{ id: ID, precoDe: 1 }];
  assert.throws(() => lerPedidoPrecos(null), cod('PEDIDO_INVALIDO'));
  assert.throws(() => lerPedidoPrecos({ itens: [], mudanca }), cod('NENHUM_APARELHO'));
  assert.throws(() => lerPedidoPrecos({ itens: Array(MAX_MUDAR_PRECOS + 1).fill(um[0]), mudanca }), cod('APARELHOS_DEMAIS'));
  assert.throws(() => lerPedidoPrecos({ itens: [um[0], um[0]], mudanca }), cod('PEDIDO_INVALIDO'));
  assert.throws(() => lerPedidoPrecos({ itens: [{ id: "x' or 1=1", precoDe: 1 }], mudanca }), cod('PEDIDO_INVALIDO'));
  assert.throws(() => lerPedidoPrecos({ itens: [{ id: ID }], mudanca }), cod('PEDIDO_INVALIDO'));
  assert.throws(() => lerPedidoPrecos({ itens: um, mudanca: { tipo: 'zerar', valor: 1 } }), cod('PEDIDO_INVALIDO'));
  assert.throws(() => lerPedidoPrecos({ itens: um, mudanca: { ...mudanca, valor: 1.5 } }), cod('DINHEIRO_INVALIDO'));
});

test('o endereço leva os filtros da lista, sem a página', () => {
  assert.equal(enderecoMudarPrecos(lerFiltros({})), '/estoque/precos');
  assert.equal(enderecoMudarPrecos(lerFiltros({ busca: 'iphone 13', condicao: 'usado', pagina: '3' })), '/estoque/precos?busca=iphone+13&condicao=usado');
});
