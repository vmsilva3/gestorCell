import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseDaVenda, comissaoDaVenda, resumirComissoes } from './comissao.ts';

const venda = { total: 300000, custo: 220000, taxas: 9000, bps: 500, base: 'lucro' as const };

test('comissão sobre o lucro: total menos custo e taxas', () => {
  assert.equal(baseDaVenda(venda), 71000);
  assert.equal(comissaoDaVenda(venda), 3550);
});

test('comissão sobre o total ignora custo e taxas', () => {
  assert.equal(comissaoDaVenda({ ...venda, base: 'total', bps: 150 }), 4500);
});

test('venda com prejuízo não gera comissão negativa', () => {
  assert.equal(baseDaVenda({ ...venda, custo: 320000 }), 0);
  assert.equal(comissaoDaVenda({ ...venda, custo: 320000 }), 0);
});

test('arredonda centavo a centavo em cada venda (metade para cima)', () => {
  assert.equal(comissaoDaVenda({ total: 1990, custo: 0, taxas: 0, bps: 250, base: 'total' }), 50); // 49,75 → 50
});

test('resumo por pessoa: vendas e serviços somados, sem quem tem 0%', () => {
  const r = resumirComissoes(
    [
      { ...venda, pessoaId: 'a', pessoa: 'Ana' },
      { ...venda, total: 100000, custo: 50000, taxas: 0, pessoaId: 'a', pessoa: 'Ana' },
      { ...venda, bps: 0, pessoaId: 'b', pessoa: 'Bruno' },
    ],
    [
      { pessoaId: 'c', pessoa: 'Caio', servicos: 18000, bps: 3000 },
      { pessoaId: 'a', pessoa: 'Ana', servicos: 10000, bps: 1000 },
      { pessoaId: 'b', pessoa: 'Bruno', servicos: 5000, bps: 0 },
    ],
  );
  assert.deepEqual(r.map((p) => p.nome), ['Ana', 'Caio']);
  const ana = r.find((p) => p.id === 'a')!;
  assert.equal(ana.vendas, 2);
  assert.equal(ana.baseVendas, 121000);
  assert.equal(ana.comissaoVendas, 3550 + 2500);
  assert.equal(ana.os, 1);
  assert.equal(ana.comissaoServicos, 1000);
  assert.equal(ana.total, 7050);
  assert.equal(r[1]!.total, 5400);
});
