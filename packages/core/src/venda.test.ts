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
