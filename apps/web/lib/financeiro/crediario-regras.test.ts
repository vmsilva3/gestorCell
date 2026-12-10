import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agruparCrediarios, linhaCliente, nomeParcela, numeroParcela, resumirClientes, rotuloCrediario, rotuloSituacao, situacaoParcela, textoEncargos, type ParcelaFicha } from './crediario-regras.ts';

const hoje = '2026-11-21';

test('linha do cliente: em aberto, atraso pela parcela mais antiga e próximo vencimento', () => {
  const l = linhaCliente([
    { vencimento: '2026-11-10', valor: 17000, valorPago: 0 },
    { vencimento: '2026-12-10', valor: 17000, valorPago: 0 },
    { vencimento: '2026-11-18', valor: 17000, valorPago: 7000 },
  ], hoje);
  assert.deepEqual(l, { emAberto: 44000, emAtraso: 27000, diasAtraso: 11, proximo: '2026-11-10' });
  assert.deepEqual(linhaCliente([{ vencimento: '2026-12-05', valor: 124000, valorPago: 0 }], hoje), { emAberto: 124000, emAtraso: 0, diasAtraso: 0, proximo: '2026-12-05' });
});

test('resumo conta clientes em aberto e em atraso', () => {
  const r = resumirClientes([
    { emAberto: 68000, emAtraso: 17000, diasAtraso: 11, proximo: '2026-11-10' },
    { emAberto: 124000, emAtraso: 0, diasAtraso: 0, proximo: '2026-12-05' },
  ]);
  assert.deepEqual(r, { emAberto: 192000, clientes: 2, emAtraso: 17000, clientesAtraso: 1 });
});

test('situação da parcela e tom do atraso', () => {
  assert.equal(rotuloSituacao(situacaoParcela({ vencimento: '2026-10-10', pagoEm: '2026-10-09' }, hoje)), 'Paga');
  assert.equal(rotuloSituacao(situacaoParcela({ vencimento: hoje, pagoEm: null }, hoje)), 'Vence hoje');
  assert.equal(rotuloSituacao(situacaoParcela({ vencimento: '2026-12-10', pagoEm: null }, hoje)), 'A vencer');
  assert.deepEqual(situacaoParcela({ vencimento: '2026-11-10', pagoEm: null }, hoje), { tipo: 'atraso', dias: 11, tom: 'grave' });
  assert.deepEqual(situacaoParcela({ vencimento: '2026-11-14', pagoEm: null }, hoje), { tipo: 'atraso', dias: 7, tom: 'leve' });
  assert.equal(rotuloSituacao(situacaoParcela({ vencimento: '2026-11-20', pagoEm: null }, hoje)), '1 dia em atraso');
});

test('número da parcela como no protótipo', () => {
  assert.equal(numeroParcela({ descricao: 'Venda VD 000001 · Crediário 3/6', parcela: 3, parcelas: 6 }), '3 de 6');
  assert.equal(numeroParcela({ descricao: 'iPhone 11 · parcela 2', parcela: null, parcelas: null }), 'Parcela 2');
  assert.equal(numeroParcela({ descricao: 'Caderno', parcela: null, parcelas: null }), 'Parcela');
});

test('parcela dentro de uma frase não repete a palavra', () => {
  assert.equal(nomeParcela({ descricao: 'Venda VD 000001 · Crediário 3/6', parcela: 3, parcelas: 6 }), 'parcela 3 de 6');
  assert.equal(nomeParcela({ descricao: 'iPhone 11 · parcela 2', parcela: null, parcelas: null }), 'parcela 2');
  assert.equal(nomeParcela({ descricao: 'Caderno', parcela: null, parcelas: null }), 'parcela');
});

const p = (o: Partial<ParcelaFicha>): ParcelaFicha => ({
  id: 'x', descricao: 'Venda VD 001240 · Crediário 1/2', parcela: 1, parcelas: 2, vencimento: '2026-11-10', valor: 17000, valorPago: 0,
  pagoEm: null, grupoId: 'g1', origem: 'venda', vendaId: 'v1', vendaNumero: 1240, itens: 'iPhone 11 64GB', ...o,
});

test('agrupa por crediário, mantém as pagas do grupo e some com o grupo quitado', () => {
  const g = agruparCrediarios([
    p({ id: 'b', parcela: 2, vencimento: '2026-12-10' }),
    p({ id: 'a', parcela: 1, vencimento: '2026-11-10', pagoEm: '2026-11-09' }),
    p({ id: 'q', grupoId: 'g2', vendaId: 'v2', vendaNumero: 7, pagoEm: '2026-10-01' }),
    p({ id: 'm', grupoId: null, vendaId: null, vendaNumero: null, itens: null, origem: 'migracao', descricao: 'iPhone 8 · parcela 3', parcela: null, parcelas: null, vencimento: '2026-11-01' }),
  ]);
  assert.deepEqual(g.map((x) => x.chave), ['migracao:iPhone 8', 'g1']);
  assert.deepEqual(g[1]!.parcelas.map((x) => x.id), ['a', 'b']);
  assert.equal(rotuloCrediario(g[1]!), 'VD 001240 · iPhone 11 64GB');
  assert.equal(rotuloCrediario(g[0]!), 'Sistema anterior · iPhone 8');
});

test('texto da multa e dos juros', () => {
  assert.equal(textoEncargos(200, 100), '1% ao mês + multa de 2%');
  assert.equal(textoEncargos(150, 0), 'Multa de 1,5%');
  assert.equal(textoEncargos(0, 125), '1,25% ao mês');
  assert.equal(textoEncargos(0, 0), 'Sem multa nem juros');
});
