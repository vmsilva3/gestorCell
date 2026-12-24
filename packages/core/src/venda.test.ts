import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularVenda, conferirDesconto, repassarTaxas, vendaFechada } from './venda.ts';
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

test('repassar a taxa no crédito: o cliente paga a taxa e a loja recebe o preço cheio', () => {
  const itens = [
    { chave: 'a', quantidade: 1, precoUnitario: 926000, custoUnitario: 900000 },
    { chave: 'b', quantidade: 1, precoUnitario: 244000, custoUnitario: 187000 },
  ];
  const venda = (pagamentos: Parameters<typeof repassarTaxas>[0]['pagamentos'], desconto: Parameters<typeof calcularVenda>[0]['desconto'] = null) => {
    const r = repassarTaxas({ itens, desconto, pagamentos });
    return { r, v: calcularVenda({ itens: r.itens, desconto, pagamentos: r.pagamentos }) };
  };
  const umaVez = venda([{ forma: 'credito', valor: 1170000, parcelas: 1, taxaBps: 350, repassarTaxa: true }]);
  assert.equal(umaVez.r.acrescimo, 42435);
  assert.deepEqual(umaVez.r.itens.map((i) => i.precoUnitario), [968435, 244000]);
  assert.deepEqual([umaVez.v.total, umaVez.v.taxas, umaVez.v.lucro], [1212435, 42435, 83000]);
  assert.equal(vendaFechada(umaVez.v), true);

  // 3x: parcelas iguais
  const tres = venda([{ forma: 'credito', valor: 1170000, parcelas: 3, taxaBps: 650, repassarTaxa: true }]);
  assert.deepEqual([tres.v.total, tres.v.total % 3, tres.v.pagamentos[0]!.liquido], [1251339, 0, 1170002]);

  // dividido: só a parte marcada no crédito paga a taxa; troca e Pix não mudam
  const dividido = venda([
    { forma: 'troca', valor: 300000 }, { forma: 'pix', valor: 200000 },
    { forma: 'credito', valor: 370000, parcelas: 1, taxaBps: 350, repassarTaxa: true }, { forma: 'credito', valor: 300000, parcelas: 1, taxaBps: 350 },
  ]);
  assert.deepEqual(dividido.v.pagamentos.map((p) => p.valor), [300000, 200000, 383420, 300000]);
  assert.equal(vendaFechada(dividido.v), true);

  // falta pagar continua a mesma parte do preço
  assert.equal(venda([{ forma: 'credito', valor: 1000000, parcelas: 1, taxaBps: 350, repassarTaxa: true }]).v.restante, 170000);
});

test('repassar a taxa: fecha com desconto e com item por quantidade; desmarcado, débito e taxa zero não mudam nada', () => {
  const produto = [{ chave: 'p', quantidade: 3, precoUnitario: 3333, custoUnitario: 1000 }];
  for (const desconto of [null, { tipo: 'valor' as const, valor: 777 }, { tipo: 'percentual' as const, bps: 733 }]) {
    for (const parcelas of [1, 2, 3, 7, 10]) {
      const total = calcularVenda({ itens: produto, desconto, pagamentos: [] }).total;
      const r = repassarTaxas({ itens: produto, desconto, pagamentos: [{ forma: 'pix', valor: 1000 }, { forma: 'credito', valor: total - 1000, parcelas, taxaBps: 1290, repassarTaxa: true }] });
      const v = calcularVenda({ itens: r.itens, desconto, pagamentos: r.pagamentos });
      assert.equal(vendaFechada(v), true, `${JSON.stringify(desconto)} ${parcelas}x`);
      assert.equal(v.total, total + r.acrescimo);
      assert.ok(v.total - v.taxas >= total, 'a loja recebe pelo menos o preço');
    }
  }
  for (const p of [{ forma: 'credito' as const, taxaBps: 350 }, { forma: 'debito' as const, taxaBps: 199, repassarTaxa: true }, { forma: 'credito' as const, taxaBps: 0, parcelas: 7, repassarTaxa: true }]) {
    const r = repassarTaxas({ itens: produto, desconto: null, pagamentos: [{ ...p, valor: 9999 }] });
    assert.deepEqual([r.acrescimo, r.pagamentos[0]!.valor, r.itens], [0, 9999, produto]);
  }
});
