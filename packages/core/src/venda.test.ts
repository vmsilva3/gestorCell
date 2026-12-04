import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularVenda, conferirDesconto, vendaFechada } from './venda.ts';
import { ErroDominio } from './erros.ts';

const ITENS = [
  { chave: 'a1', quantidade: 1, precoUnitario: 300000, custoUnitario: 220000 },
  { chave: 'p1', quantidade: 2, precoUnitario: 5000, custoUnitario: 1000 },
];

test('subtotal, desconto em R$ rateado pelo valor e total', () => {
  const v = calcularVenda({ itens: ITENS, desconto: { tipo: 'valor', valor: 10000 }, pagamentos: [] });
  assert.equal(v.subtotal, 310000);
  assert.equal(v.desconto, 10000);
  assert.equal(v.total, 300000);
  assert.deepEqual(v.itens.map((i) => [i.desconto, i.total]), [[9677, 290323], [323, 9677]]);
  assert.equal(v.itens.reduce((a, i) => a + i.total, 0), v.total);
  assert.equal(v.restante, 300000);
  assert.equal(vendaFechada(v), false);
});

test('desconto em %, pagamento misto com cartão: taxa, líquido e lucro', () => {
  const v = calcularVenda({
    itens: ITENS, desconto: { tipo: 'percentual', bps: 500 },
    pagamentos: [{ forma: 'pix', valor: 94500 }, { forma: 'credito', valor: 200000, parcelas: 3, taxaBps: 549 }],
  });
  assert.equal(v.desconto, 15500);
  assert.equal(v.total, 294500);
  assert.equal(v.descontoBps, 500);
  assert.equal(v.pagamentos[1]!.taxa, 10980);
  assert.equal(v.pagamentos[1]!.liquido, 189020);
  assert.equal(v.taxas, 10980);
  assert.equal(v.custo, 222000);
  assert.equal(v.lucro, 294500 - 10980 - 222000);
  assert.equal(vendaFechada(v), true);
});

test('dinheiro a mais vira troco; outra forma a mais é recusada', () => {
  const v = calcularVenda({ itens: [ITENS[1]!], desconto: null, pagamentos: [{ forma: 'dinheiro', valor: 20000 }] });
  assert.equal(v.total, 10000);
  assert.equal(v.troco, 10000);
  assert.deepEqual(v.pagamentos.map((p) => [p.forma, p.valor]), [['dinheiro', 10000]]);
  assert.equal(vendaFechada(v), true);
  assert.throws(() => calcularVenda({ itens: [ITENS[1]!], desconto: null, pagamentos: [{ forma: 'pix', valor: 10001 }] }),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'PAGAMENTO_A_MAIS');
});

test('erros: venda vazia, desconto maior que a venda, cartão sem maquininha, quantidade inválida', () => {
  const codigo = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;
  assert.throws(() => calcularVenda({ itens: [], desconto: null, pagamentos: [] }), codigo('VENDA_VAZIA'));
  assert.throws(() => calcularVenda({ itens: ITENS, desconto: { tipo: 'valor', valor: 310001 }, pagamentos: [] }), codigo('DESCONTO_MAIOR_QUE_VENDA'));
  assert.throws(() => calcularVenda({ itens: ITENS, desconto: null, pagamentos: [{ forma: 'debito', valor: 100 }] }), codigo('PAGAMENTO_SEM_TAXA'));
  assert.throws(() => calcularVenda({ itens: [{ ...ITENS[0]!, quantidade: 0 }], desconto: null, pagamentos: [] }), codigo('QUANTIDADE_INVALIDA'));
});

test('limite de desconto: acima só com permissão', () => {
  assert.doesNotThrow(() => conferirDesconto(1000, 1000, false));
  assert.throws(() => conferirDesconto(1001, 1000, false), (e: unknown) => e instanceof ErroDominio && /limite de 10%/.test(e.message));
  assert.doesNotThrow(() => conferirDesconto(5000, 1000, true));
});

test('troca entra como pagamento sem taxa e não vira troco nem passa da venda', () => {
  const v = calcularVenda({ itens: [ITENS[0]!], desconto: null, pagamentos: [{ forma: 'troca', valor: 150000 }, { forma: 'pix', valor: 150000 }] });
  assert.equal(v.pago, 300000);
  assert.equal(v.taxas, 0);
  assert.equal(v.lucro, 300000 - 220000);
  assert.throws(() => calcularVenda({ itens: [ITENS[1]!], desconto: null, pagamentos: [{ forma: 'troca', valor: 10001 }] }),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'TROCA_MAIOR_QUE_VENDA');
});

test('repassar a taxa no preço: sobe o aparelho até o total crescer o acréscimo', async () => {
  const { repassarTaxaNoPreco } = await import('./venda.ts');
  const itens = [
    { chave: 'a', quantidade: 1, precoUnitario: 300000, custoUnitario: 200000 },
    { chave: 'p', quantidade: 2, precoUnitario: 3000, custoUnitario: 1000 },
  ];
  const r = repassarTaxaNoPreco({ itens, desconto: null, acrescimo: 33300 });
  assert.deepEqual(r, { chave: 'a', precoUnitario: 333300, acrescimoReal: 33300 });
  // com desconto em valor, o desconto não muda e a subida é igual ao acréscimo
  const v = repassarTaxaNoPreco({ itens, desconto: { tipo: 'valor', valor: 5000 }, acrescimo: 1234 });
  assert.deepEqual(v, { chave: 'a', precoUnitario: 301234, acrescimoReal: 1234 });
  // com desconto percentual, sobe o bastante para o total crescer pelo menos o acréscimo, e não mais que isso
  for (const bps of [500, 1000, 1500]) {
    for (const acrescimo of [1, 99, 12345, 33300]) {
      const d = { tipo: 'percentual' as const, bps };
      const x = repassarTaxaNoPreco({ itens, desconto: d, acrescimo });
      const antes = calcularVenda({ itens, desconto: d, pagamentos: [] }).total;
      const total = (p: number) => calcularVenda({ itens: itens.map((i) => (i.chave === 'a' ? { ...i, precoUnitario: p } : i)), desconto: d, pagamentos: [] }).total;
      assert.ok(total(x.precoUnitario) - antes >= acrescimo, `${bps}/${acrescimo}`);
      assert.ok(total(x.precoUnitario - 1) - antes < acrescimo, `mínimo ${bps}/${acrescimo}`);
      assert.equal(x.acrescimoReal, total(x.precoUnitario) - antes);
    }
  }
  // sem item de quantidade 1: sobe por unidade o de maior valor (pode passar alguns centavos)
  const so = repassarTaxaNoPreco({ itens: [{ chave: 'p', quantidade: 3, precoUnitario: 1000, custoUnitario: 0 }], desconto: null, acrescimo: 100 });
  assert.deepEqual(so, { chave: 'p', precoUnitario: 1034, acrescimoReal: 102 });
  assert.equal(repassarTaxaNoPreco({ itens, desconto: null, acrescimo: 0 }).precoUnitario, 300000);
  assert.throws(() => repassarTaxaNoPreco({ itens, desconto: { tipo: 'percentual', bps: 10_000 }, acrescimo: 10 }), ErroDominio);
});
