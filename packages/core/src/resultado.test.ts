import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularDre, limitesDoMes, projetarFluxo } from './resultado.ts';

test('quanto sobrou: vendas − custo − taxas − despesas + outras receitas', () => {
  const d = calcularDre({
    vendas: 1_000_000, custo: 600_000, taxas: 20_000, outrasReceitas: 5_000,
    despesas: [
      { categoria: 'Aluguel', natureza: 'fixa', valor: 150_000 },
      { categoria: 'Marketing', natureza: 'variavel', valor: 30_000 },
      { categoria: 'Marketing', natureza: 'variavel', valor: 10_000 },
      { categoria: '', natureza: null, valor: 5_000 },
    ],
  });
  assert.equal(d.margem, 380_000);
  assert.equal(d.despesasFixas, 150_000);
  assert.equal(d.despesasVariaveis, 45_000);
  assert.equal(d.sobrou, 190_000);
  assert.equal(d.margemLiquidaBps, 1900);
  assert.deepEqual(d.porCategoria.map((c) => [c.categoria, c.valor]), [['Aluguel', 150_000], ['Marketing', 40_000], ['Sem categoria', 5_000]]);
  assert.equal(calcularDre({ vendas: 0, custo: 0, taxas: 0, outrasReceitas: 0, despesas: [] }).margemLiquidaBps, 0);
});

test('limites do mês', () => {
  assert.deepEqual(limitesDoMes('2026-02'), { inicio: '2026-02-01', fim: '2026-02-28' });
  assert.deepEqual(limitesDoMes('2028-02'), { inicio: '2028-02-01', fim: '2028-02-29' });
  assert.deepEqual(limitesDoMes('2026-12'), { inicio: '2026-12-01', fim: '2026-12-31' });
});

test('fluxo de caixa: vencidas à parte e saldo acumulado em 30/60/90 dias', () => {
  const r = projetarFluxo(100_000, [
    { tipo: 'receber', falta: 20_000, vencimento: '2026-11-20' },
    { tipo: 'pagar', falta: 50_000, vencimento: '2026-12-05' },
    { tipo: 'receber', falta: 30_000, vencimento: '2026-12-29' },
    { tipo: 'pagar', falta: 10_000, vencimento: '2027-01-15' },
    { tipo: 'receber', falta: 5_000, vencimento: '2027-02-20' },
    { tipo: 'pagar', falta: 99_000, vencimento: '2027-06-01' },
  ], '2026-11-29');
  assert.deepEqual([r.vencidas.entradas, r.vencidas.saidas], [20_000, 0]);
  assert.deepEqual(r.faixas.map((f) => [f.entradas, f.saidas, f.saldoFinal]), [[30_000, 50_000, 80_000], [0, 10_000, 70_000], [5_000, 0, 75_000]]);
  assert.deepEqual(r.faixas.map((f) => f.ate), ['2026-12-29', '2027-01-28', '2027-02-27']);
});

test('resultado com devolução: sai da venda e o custo do que voltou ao estoque não conta', () => {
  const d = calcularDre({ vendas: 100000, custo: 60000, taxas: 2000, despesas: [], outrasReceitas: 0, devolucoes: 20000, custoDevolvido: 12000 });
  assert.equal(d.devolucoes, 20000);
  assert.equal(d.custo, 48000);
  assert.equal(d.margem, 100000 - 20000 - 48000 - 2000);
  assert.equal(d.margemLiquidaBps, Math.round((30000 * 10_000) / 80000));
});
