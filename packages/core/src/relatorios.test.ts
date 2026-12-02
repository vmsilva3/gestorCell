import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faixaParado, gerarCsv, larguraDasBarras, lerPeriodo, margemPorTipo } from './relatorios.ts';
import { ErroDominio } from './erros.ts';

test('período: padrão é o mês de hoje; invertido e longo recusados', () => {
  assert.deepEqual(lerPeriodo(undefined, undefined, '2026-11-29'), { de: '2026-11-01', ate: '2026-11-29' });
  assert.deepEqual(lerPeriodo('2026-10-01', '2026-10-31', '2026-11-29'), { de: '2026-10-01', ate: '2026-10-31' });
  assert.throws(() => lerPeriodo('2026-11-10', '2026-11-01', '2026-11-29'), ErroDominio);
  assert.throws(() => lerPeriodo('2024-01-01', '2026-11-29', '2026-11-29'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PERIODO_LONGO');
});

test('CSV para Excel: BOM, ponto e vírgula, dinheiro com vírgula, aspas e fórmula neutralizada', () => {
  const csv = gerarCsv(['Venda', 'Cliente', 'Total'], [
    ['VD 000001', 'Maria; Souza', { centavos: 299980 }],
    ['VD 000002', '=HYPERLINK("x")', { centavos: -1990 }],
    ['VD 000003', null, 5],
  ]);
  assert.ok(csv.startsWith('﻿Venda;Cliente;Total\r\n'));
  assert.match(csv, /VD 000001;"Maria; Souza";2999,80\r\n/);
  assert.match(csv, /VD 000002;"'=HYPERLINK\(""x""\)";-19,90\r\n/);
  assert.match(csv, /VD 000003;;5\r\n$/);
});

test('aparelho parado: 60 dias atenção, 90 parado', () => {
  assert.equal(faixaParado(10), 'normal');
  assert.equal(faixaParado(60), 'atencao');
  assert.equal(faixaParado(120), 'parado');
});

test('barras do painel: % da maior, fio de 2% para valor pequeno, zero sem barra', () => {
  assert.deepEqual(larguraDasBarras([50000, 25000, 100, 0]), [100, 50, 2, 0]);
  assert.deepEqual(larguraDasBarras([0, 0]), [0, 0]);
  assert.deepEqual(larguraDasBarras([]), []);
  assert.deepEqual(larguraDasBarras([-500, 1000]), [0, 100]);
});

test('margem por tipo: soma as linhas, ordem fixa, tipo sem venda fica de fora', () => {
  const r = margemPorTipo([
    { tipo: 'servico', total: 20000, custo: 5000 },
    { tipo: 'aparelho', total: 300000, custo: 250000 },
    { tipo: 'aparelho', total: 100000, custo: 90000 },
    { tipo: 'produto', total: 0, custo: 0 },
  ]);
  assert.deepEqual(r, [
    { tipo: 'aparelho', rotulo: 'Aparelhos', total: 400000, lucro: 60000, margemBps: 1500 },
    { tipo: 'servico', rotulo: 'Serviços', total: 20000, lucro: 15000, margemBps: 7500 },
  ]);
  assert.deepEqual(margemPorTipo([]), []);
  assert.throws(() => margemPorTipo([{ tipo: 'produto', total: 10.5, custo: 0 }]));
});
