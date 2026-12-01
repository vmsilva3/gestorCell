import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from '@gestorcell/core';
import { mensagemOrcamento, montarOrcamento } from './regras.ts';
import type { EstadoPdv } from '../vendas/espera.ts';
import type { ConfigVenda, ItemDoBanco } from '../vendas/regras.ts';

const A = '11111111-1111-4111-8111-111111111111';
const P = '22222222-2222-4222-8222-222222222222';
const ITENS: ItemDoBanco[] = [
  { tipo: 'aparelho', id: A, descricao: 'iPhone 15 128 GB Preto', precoTabela: 429900, custo: 350000, condicao: 'lacrado' },
  { tipo: 'produto', id: P, descricao: 'Capa', precoTabela: 12000, custo: 1000, condicao: null },
];
const CONFIG: ConfigVenda = { descontoMaximoBps: 1000, garantiaDias: { lacrado: 365, seminovo: 90, usado: 90, produto: 0 } };
const TABELA = { debitoBps: 199, creditoBps: [349, 499] };
const sem = { editarPreco: false, descontoAcimaDoLimite: false };
const com = { editarPreco: true, descontoAcimaDoLimite: false };
const codigo = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;
const estado = (e: Partial<EstadoPdv> = {}): EstadoPdv => ({
  linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, precoTexto: '4.299,00' }, { tipo: 'produto', id: P, quantidade: 1, precoTexto: '120,00' }],
  descTipo: 'valor', descTexto: '', cliente: null, trocas: [], observacao: '', ...e,
});
const monta = (e: EstadoPdv, pode = sem) => montarOrcamento(e, ITENS, ['iPhone 12 64 GB'], TABELA, CONFIG, pode);

test('sem permissão de preço vale o preço do banco, mesmo com outro na tela', () => {
  const e = estado({ linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, precoTexto: '1,00' }] });
  const m = monta(e);
  assert.equal(m.resumo.total, 429900);
  assert.equal(m.estado.linhas[0]!.precoTexto, '4.299,00');
  assert.equal(monta(e, com).resumo.total, 100);
});

test('troca pelo nome do catálogo abate do total; parcelado com a taxa', () => {
  const { resumo } = monta(estado({ trocas: [{ modeloTexto: ' iphone 12 64 gb ', valorTexto: '1.300,00', imei: '356938035643809' }] }));
  assert.deepEqual(resumo.trocas, [{ descricao: 'iPhone 12 64 GB', valor: 130000 }]);
  assert.equal(resumo.total, 311900);
  assert.equal(resumo.parcelado!.parcelas, 2);
  assert.equal(resumo.itens[0]!.descricao, 'iPhone 15 128 GB Preto · lacrado');
  const publico = JSON.stringify(resumo);
  assert.ok(!publico.includes('356938035643809') && !publico.includes('350000'));
  assert.throws(() => monta(estado({ trocas: [{ modeloTexto: 'Qualquer texto', valorTexto: '10,00' }] })), codigo('TROCA_SEM_MODELO'));
  assert.throws(() => monta(estado({ trocas: [{ modeloTexto: 'iPhone 12 64 GB', valorTexto: '9.000,00' }] })), codigo('TROCA_MAIOR_QUE_VENDA'));
});

test('limite de desconto, item fora de venda, item repetido e sem preço', () => {
  assert.throws(() => monta(estado({ descTipo: 'percentual', descTexto: '11' })), codigo('DESCONTO_ACIMA_DO_LIMITE'));
  assert.equal(monta(estado({ descTipo: 'percentual', descTexto: '10' })).resumo.desconto, 44190);
  assert.throws(() => montarOrcamento(estado(), [], [], null, CONFIG, sem), codigo('ITEM_INDISPONIVEL'));
  const l = estado().linhas[0]!;
  assert.throws(() => monta(estado({ linhas: [l, l] })), codigo('ITEM_REPETIDO'));
  assert.throws(() => montarOrcamento(estado(), ITENS.map((i) => ({ ...i, precoTabela: null })), [], null, CONFIG, sem), codigo('SEM_PRECO'));
});

test('mensagem do WhatsApp', () => {
  const t = mensagemOrcamento({ loja: 'Loja X', numero: 12, cliente: 'Carla Dias', validade: '2026-12-07', resumo: monta(estado()).resumo }, 'https://x/o/abc');
  assert.match(t, /^Olá, Carla! Seu orçamento OV 000012 da Loja X/);
  assert.match(t, /2x de .* Válido até 07\/12\/2026\./);
  assert.ok(t.endsWith('https://x/o/abc'));
});
