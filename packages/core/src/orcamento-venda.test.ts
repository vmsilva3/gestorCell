import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from './erros.ts';
import { liquidoDe } from './taxas.ts';
import { calcularVenda } from './venda.ts';
import { parceladoDoOrcamento, resumirOrcamentoVenda, situacaoDoOrcamentoVenda, validadeDoOrcamento } from './orcamento-venda.ts';

const TABELA = { debitoBps: 199, creditoBps: [349, 499, 960] };
const codigo = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;

test('parcelado: maior número de parcelas, e a loja recebe pelo menos o total', () => {
  const p = parceladoDoOrcamento(311900, TABELA)!;
  assert.equal(p.parcelas, 3);
  assert.equal(p.valorParcela * 3, p.total);
  assert.ok(liquidoDe(p.total, 960) >= 311900);
  assert.equal(parceladoDoOrcamento(311900, null), null);
  assert.equal(parceladoDoOrcamento(0, TABELA), null);
  assert.equal(parceladoDoOrcamento(1000, { debitoBps: 199, creditoBps: [349] }), null); // só à vista
});

test('resumo: itens cheios, desconto e troca abatem do total, sem custo', () => {
  const venda = calcularVenda({
    itens: [{ chave: 'a', quantidade: 1, precoUnitario: 429900, custoUnitario: 350000 }, { chave: 'b', quantidade: 2, precoUnitario: 6000, custoUnitario: 1000 }],
    desconto: { tipo: 'valor', valor: 1900 },
    pagamentos: [{ forma: 'troca', valor: 130000 }],
  });
  const r = resumirOrcamentoVenda(venda, ['iPhone 15', 'Capa'], [{ descricao: 'iPhone 12', valor: 130000 }], TABELA);
  assert.deepEqual(r.itens, [{ descricao: 'iPhone 15', quantidade: 1, preco: 429900, total: 429900 }, { descricao: 'Capa', quantidade: 2, preco: 6000, total: 12000 }]);
  assert.deepEqual([r.subtotal, r.desconto, r.total], [441900, 1900, 310000]);
  assert.ok(!JSON.stringify(r).includes('custo'));
  assert.throws(() => resumirOrcamentoVenda(venda, ['só um'], [], null), codigo('ORCAMENTO_INVALIDO'));
  assert.throws(() => resumirOrcamentoVenda(venda, ['a', 'b'], [{ descricao: 'x', valor: 500000 }], null), codigo('TROCA_MAIOR_QUE_VENDA'));
});

test('validade e situação', () => {
  assert.equal(validadeDoOrcamento('2026-11-30', 7), '2026-12-07');
  assert.throws(() => validadeDoOrcamento('2026-11-30', 0), codigo('VALIDADE_INVALIDA'));
  assert.throws(() => validadeDoOrcamento('2026-11-30', 91), codigo('VALIDADE_INVALIDA'));
  assert.equal(situacaoDoOrcamentoVenda('aberto', '2026-12-07', '2026-12-07'), 'aberto');
  assert.equal(situacaoDoOrcamentoVenda('aberto', '2026-12-07', '2026-12-08'), 'vencido');
  assert.equal(situacaoDoOrcamentoVenda('aceito', '2026-12-07', '2026-12-08'), 'aceito');
  assert.equal(situacaoDoOrcamentoVenda('vendido', '2026-12-07', '2026-12-08'), 'vendido');
  assert.equal(situacaoDoOrcamentoVenda('vendido', '2026-12-07', '2026-12-08', true), 'cancelado');
});
