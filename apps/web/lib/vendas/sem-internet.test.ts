import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ItemParaVenda } from './dados.ts';
import { buscarClientesNoRetrato, buscarNoRetrato, chaveDoArmazenamento, descontarGuardadas, ehFaltaDeConexao, lerGuardadas, tirarDoRetrato } from './sem-internet.ts';

const aparelho = (id: string, descricao: string, imei1: string | null, extra: Partial<ItemParaVenda> = {}): ItemParaVenda => ({
  tipo: 'aparelho', id, descricao, detalhe: imei1 ? `IMEI ${imei1}` : 'IMEI pendente', preco: 300000, custo: null, saldo: null,
  status: 'disponivel', pendente: imei1 === null, imei1, imei2: null, serial: null, codigo: null, ...extra,
});
const produto = (id: string, descricao: string, codigo: string | null, saldo: number): ItemParaVenda => ({
  tipo: 'produto', id, descricao, detalhe: codigo ? `Código ${codigo}` : 'Sem código', preco: 5000, custo: null, saldo,
  status: null, pendente: false, imei1: null, imei2: null, serial: null, codigo,
});
const retrato = [
  aparelho('a1', 'iPhone 13 128 GB Estelar', '356938035643809'),
  aparelho('a2', 'iPhone 13 128 GB Azul', null),
  aparelho('a3', 'Galaxy S23 256 GB Preto', '490154203237518', { serial: 'R5CW12ABC' }),
  produto('p1', 'Capinha iPhone 13', '7891234567895', 5),
  produto('p2', 'Película iPhone 13', null, 2),
];

test('buscarNoRetrato: IMEI, final do IMEI, série, código de barras e nome, como no servidor', () => {
  assert.deepEqual(buscarNoRetrato(retrato, '35693 8035 643809').map((i) => i.id), ['a1']);
  assert.deepEqual(buscarNoRetrato(retrato, '643809').map((i) => i.id), ['a1']);
  assert.deepEqual(buscarNoRetrato(retrato, 'r5cw12abc').map((i) => i.id), ['a3']);
  assert.deepEqual(buscarNoRetrato(retrato, '7891234567895').map((i) => i.id), ['p1']);
  // nome: aparelho com IMEI pendente vai depois; produtos em ordem alfabética
  assert.deepEqual(buscarNoRetrato(retrato, 'iphone 13').map((i) => i.id), ['a1', 'a2', 'p1', 'p2']);
  assert.deepEqual(buscarNoRetrato(retrato, 'x'), []);
  assert.deepEqual(buscarNoRetrato(retrato, 'Xiaomi'), []);
});

test('busca offline encontra o aparelho pelo final do segundo IMEI', () => {
  const dual = aparelho('dual', 'Dual SIM', '356938035643809', { imei2: '490154203237518' });
  assert.deepEqual(buscarNoRetrato([dual], '237518'), [dual]);
});

test('buscarClientesNoRetrato: nome ou WhatsApp a partir de 4 dígitos', () => {
  const clientes = [
    { id: 'c1', nome: 'Maria Souza', whatsapp: '11987654321', origem: null },
    { id: 'c2', nome: 'João Lima', whatsapp: null, origem: null },
  ];
  assert.deepEqual(buscarClientesNoRetrato(clientes, 'mari').map((c) => c.id), ['c1']);
  assert.deepEqual(buscarClientesNoRetrato(clientes, '(11) 9876').map((c) => c.id), ['c1']);
  assert.deepEqual(buscarClientesNoRetrato(clientes, '987'), []);
});

test('tirarDoRetrato: aparelho vendido sai e o saldo do produto baixa', () => {
  const depois = tirarDoRetrato(retrato, [{ tipo: 'aparelho', id: 'a1', quantidade: 1 }, { tipo: 'produto', id: 'p1', quantidade: 2 }, { tipo: 'produto', id: 'p2', quantidade: 9 }]);
  assert.deepEqual(depois.map((i) => i.id), ['a2', 'a3', 'p1', 'p2']);
  assert.equal(depois.find((i) => i.id === 'p1')!.saldo, 3);
  assert.equal(depois.find((i) => i.id === 'p2')!.saldo, 0);
});

test('lerGuardadas: só o que tem chave, hora, caixa e situação válidos; JSON quebrado vira lista vazia', () => {
  const boa = {
    chave: '6f9619ff-8b86-4011-b42d-00cf4fc964ff', vendidaEm: '2026-12-09T15:00:00.000Z', caixaId: 'cx', carrinho: {},
    estado: { linhas: [] }, itens: [], resumo: { total: 100, itens: [], pagamentos: [] }, situacao: 'aguardando', erro: null,
  };
  assert.equal(lerGuardadas(JSON.stringify([boa, { ...boa, chave: 'x' }, { ...boa, situacao: 'enviada' }, { ...boa, vendidaEm: 'ontem' }])).length, 1);
  assert.deepEqual(lerGuardadas('{quebrado'), []);
  assert.throws(() => lerGuardadas('{quebrado', true));
  assert.throws(() => lerGuardadas(JSON.stringify([boa, { ...boa, resumo: {} }]), true));
  assert.deepEqual(lerGuardadas(null, true), []);
  assert.deepEqual(lerGuardadas(null), []);
  assert.deepEqual(lerGuardadas('{"a":1}'), []);
});

test('atualizar o estoque offline mantém as baixas ainda guardadas sem acumulá-las', () => {
  const estado = { descTipo: 'valor' as const, descTexto: '', cliente: null, trocas: [], observacao: '', linhas: [
    { tipo: 'aparelho' as const, id: 'a1', quantidade: 1, precoTexto: '' },
    { tipo: 'produto' as const, id: 'p1', quantidade: 2, precoTexto: '' },
  ] };
  const atualizar = () => descontarGuardadas(retrato, [{ estado }]);
  assert.ok(!atualizar().some(i => i.id === 'a1'));
  assert.equal(atualizar().find(i => i.id === 'p1')?.saldo, 3);
  assert.equal(descontarGuardadas(retrato, []).find(i => i.id === 'p1')?.saldo, 5);
});

test('chaveDoArmazenamento separa empresa e usuário; falta de conexão é o TypeError do fetch', () => {
  assert.notEqual(chaveDoArmazenamento('e1', 'u1'), chaveDoArmazenamento('e1', 'u2'));
  assert.equal(ehFaltaDeConexao(new TypeError('Failed to fetch')), true);
  assert.equal(ehFaltaDeConexao(new Error('PRECO_SEM_PERMISSAO')), false);
});
