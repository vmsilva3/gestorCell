import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularResumo, legendaDivergencias, linhasContagem, mensagemLeitura, normalizarLeitura, precisaAtencao, planilhaInventario, progressoContagem, tempoDesde, totalDivergencias, tudoConfere } from './regras.ts';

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

test('em conserto e não bipado fica fora da loja, não falta', () => {
  const r = calcularResumo({
    emEstoque: [
      { id: 'a', nome: 'iPhone 13', codigo: '1', status: 'Disponível' },
      { id: 'b', nome: 'iPhone 14', codigo: '2', status: 'Disponível' },
      { id: 'c', nome: 'iPhone 12', codigo: '3', status: 'Em conserto', foraDaLoja: true },
      { id: 'd', nome: 'iPhone 11', codigo: '4', status: 'Em conserto', foraDaLoja: true },
    ],
    lidosAparelhos: [{ id: 'a', nome: 'iPhone 13', status: 'Disponível', emEstoque: true }, { id: 'd', nome: 'iPhone 11', status: 'Em conserto', emEstoque: true }],
    naoEncontrados: [], produtosContados: [], produtosComSaldo: [],
  });
  assert.equal(r.aparelhosEsperados, 3);
  assert.equal(r.aparelhosConferidos, 2);
  assert.deepEqual(r.aparelhosFaltando.map((a) => a.id), ['b']);
  assert.deepEqual(r.aparelhosForaDaLoja?.map((a) => a.id), ['c']);
  assert.deepEqual(r.aparelhosEncontrados?.map((a) => a.id), ['a', 'd']);
  assert.equal(progressoContagem(r), 66);
  assert.ok(!tudoConfere(r));
});

test('linhas da contagem: atenção primeiro, com os selos do protótipo', () => {
  const r = calcularResumo({
    emEstoque: [
      { id: 'a', nome: 'iPhone 13', codigo: '1', status: 'Disponível' },
      { id: 'b', nome: 'iPhone 14', codigo: '2', status: 'Disponível' },
      { id: 'c', nome: 'iPhone 12', codigo: '3', status: 'Em conserto', foraDaLoja: true },
    ],
    lidosAparelhos: [{ id: 'a', nome: 'iPhone 13', status: 'Disponível', emEstoque: true }, { id: 'v', nome: 'iPhone X', status: 'Vendido', emEstoque: false }],
    naoEncontrados: ['ZZ'], produtosContados: [], produtosComSaldo: [],
  });
  const l = linhasContagem(r);
  assert.deepEqual(l.map((x) => x.situacao), ['faltando', 'divergente', 'fora_do_sistema', 'fora_da_loja', 'encontrado']);
  assert.deepEqual(l.map((x) => x.rotulo), ['Não encontrado', 'Bipado, mas consta vendido', 'Não cadastrado', 'Fora da loja: em conserto', 'Encontrado']);
  assert.deepEqual(l.filter(precisaAtencao).map((x) => x.chave), ['b', 'v', 'codigo-ZZ']);
  assert.equal(totalDivergencias(r), 2);
  assert.equal(legendaDivergencias(r), '1 consta vendido · 1 fora do sistema');
});

test('resumo guardado antes de dez/2026 (sem encontrados nem fora da loja) ainda monta as linhas', () => {
  const antigo = { aparelhosEsperados: 1, aparelhosConferidos: 0, aparelhosFaltando: [{ id: 'a', nome: 'X', codigo: null }],
    aparelhosForaDoEstoque: [], naoEncontrados: [], produtos: [], produtosNaoContados: [] };
  assert.deepEqual(linhasContagem(antigo).map((x) => x.situacao), ['faltando']);
  assert.equal(legendaDivergencias(antigo), 'nada fora do lugar');
});

test('tempo desde a última leitura e progresso', () => {
  const agora = new Date('2026-12-02T15:00:00Z');
  assert.equal(tempoDesde(null, agora), 'nenhuma leitura ainda');
  assert.equal(tempoDesde(new Date('2026-12-02T14:59:30Z'), agora), 'agora mesmo');
  assert.equal(tempoDesde(new Date('2026-12-02T14:56:00Z'), agora), 'há 4 min');
  assert.equal(tempoDesde(new Date('2026-12-02T12:00:00Z'), agora), 'há 3 h');
  assert.equal(tempoDesde(new Date('2026-11-30T12:00:00Z'), agora), 'há 2 dias');
  assert.equal(progressoContagem({ aparelhosConferidos: 27, aparelhosEsperados: 31 }), 87);
  assert.equal(progressoContagem({ aparelhosConferidos: 0, aparelhosEsperados: 0 }), 0);
  assert.equal(progressoContagem({ aparelhosConferidos: 5, aparelhosEsperados: 3 }), 100);
});

test('planilha: aparelhos e depois acessórios', () => {
  const r = calcularResumo({
    emEstoque: [{ id: 'a', nome: 'iPhone 13', codigo: '1', status: 'Disponível' }],
    lidosAparelhos: [], naoEncontrados: [],
    produtosContados: [{ id: 'p', nome: 'Capinha', saldo: 5, contado: 4 }], produtosComSaldo: [{ id: 'q', nome: 'Película', saldo: 2 }],
  });
  const p = planilhaInventario(r);
  assert.deepEqual(p.cabecalho, ['Modelo', 'IMEI ou série', 'No sistema', 'Na contagem']);
  assert.deepEqual(p.linhas, [
    ['iPhone 13', '1', 'Disponível', 'Não encontrado'], [], ['Acessório ou peça', 'No sistema', 'Contado', 'Diferença'],
    ['Capinha', 5, 4, -1], ['Película', 2, null, 'não bipado'],
  ]);
});
