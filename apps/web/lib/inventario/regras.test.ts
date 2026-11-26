import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularResumo, mensagemLeitura, normalizarLeitura, tudoConfere } from './regras.ts';

test('leitura: IMEI com espaços da etiqueta, série e código de barras', () => {
  assert.deepEqual(normalizarLeitura(' 35 693803 564380 9 '), { codigo: '356938035643809', soDigitos: true });
  assert.deepEqual(normalizarLeitura('f2lxk9abc1'), { codigo: 'F2LXK9ABC1', soDigitos: false });
  assert.deepEqual(normalizarLeitura('7891234567895'), { codigo: '7891234567895', soDigitos: false });
  assert.deepEqual(normalizarLeitura('cap-ip13'), { codigo: 'CAP-IP13', soDigitos: false });
  for (const ruim of ['', '   ', '<script>', 'x'.repeat(41), 5]) assert.equal(normalizarLeitura(ruim), null);
});

test('mensagens da leitura', () => {
  assert.equal(mensagemLeitura({ tipo: 'aparelho', situacao: 'conferido', nome: 'iPhone 13', status: 'Disponível' }).ok, true);
  assert.match(mensagemLeitura({ tipo: 'aparelho', situacao: 'fora_do_estoque', nome: 'iPhone 13', status: 'Vendido' }).texto, /não deveria estar/);
  assert.match(mensagemLeitura({ tipo: 'produto', nome: 'Capinha', contado: 3 }).texto, /3 contados/);
  assert.equal(mensagemLeitura({ tipo: 'nao_encontrado', codigo: 'X1' }).ok, false);
});

test('resumo: faltando, fora do estoque, não encontrados e diferenças de produto', () => {
  const r = calcularResumo({
    emEstoque: [{ id: 'a', nome: 'iPhone 13', codigo: '1' }, { id: 'b', nome: 'iPhone 14', codigo: '2' }],
    lidosAparelhos: [{ id: 'a', nome: 'iPhone 13', status: 'Disponível', emEstoque: true }, { id: 'c', nome: 'iPhone 12', status: 'Vendido', emEstoque: false }],
    naoEncontrados: ['X', 'X'],
    produtosContados: [{ id: 'p', nome: 'Capinha', saldo: 10, contado: 7 }],
    produtosComSaldo: [{ id: 'p', nome: 'Capinha', saldo: 10 }, { id: 'q', nome: 'Película', saldo: 4 }, { id: 'z', nome: 'Zerado', saldo: 0 }],
  });
  assert.equal(r.aparelhosConferidos, 1);
  assert.deepEqual(r.aparelhosFaltando.map((a) => a.id), ['b']);
  assert.deepEqual(r.aparelhosForaDoEstoque.map((a) => a.id), ['c']);
  assert.deepEqual(r.naoEncontrados, ['X']);
  assert.equal(r.produtos[0]?.diferenca, -3);
  assert.deepEqual(r.produtosNaoContados.map((p) => p.id), ['q']);
  assert.ok(!tudoConfere(r));
});

test('tudo confere quando bate', () => {
  const r = calcularResumo({
    emEstoque: [{ id: 'a', nome: 'X', codigo: null }],
    lidosAparelhos: [{ id: 'a', nome: 'X', status: 'Disponível', emEstoque: true }],
    naoEncontrados: [], produtosContados: [{ id: 'p', nome: 'C', saldo: 2, contado: 2 }], produtosComSaldo: [{ id: 'p', nome: 'C', saldo: 2 }],
  });
  assert.ok(tudoConfere(r));
});
