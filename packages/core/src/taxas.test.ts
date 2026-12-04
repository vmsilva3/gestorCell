import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cobrarParaReceber, dividirEmParcelas, liquidoDe, simularCobranca, taxaDaForma, taxaSobre } from './taxas.ts';
import { ErroDominio } from './erros.ts';

test('taxa e líquido', () => {
  assert.equal(taxaSobre(300000, 315), 9450);
  assert.equal(liquidoDe(300000, 315), 290550);
  assert.equal(liquidoDe(0, 315), 0);
});

test('calculadora: a loja sempre recebe pelo menos o desejado, com o menor total possível', () => {
  for (const liquido of [0, 1, 99, 100, 12345, 300000, 999999]) {
    for (const bps of [0, 137, 315, 459, 1209, 1339]) {
      for (const n of [1, 2, 3, 10, 12, 18]) {
        const c = cobrarParaReceber(liquido, bps, n);
        assert.ok(c.liquido >= liquido, `liquido ${liquido} bps ${bps} n ${n}`);
        assert.equal(c.valorParcela * c.parcelas, c.bruto);
        assert.ok(Number.isInteger(c.valorParcela));
        assert.equal(c.taxa + c.liquido, c.bruto);
        // mínimo: um múltiplo de n abaixo já não cobriria o desejado
        if (c.bruto >= n) assert.ok(liquidoDe(c.bruto - n, bps) < liquido || c.bruto - n < 0, `não é mínimo: ${liquido}/${bps}/${n}`);
      }
    }
  }
});

test('calculadora: exemplo da tela (R$ 3.000 em 10x a 9,99%)', () => {
  const c = cobrarParaReceber(300000, 999, 10);
  assert.equal(c.bruto, 333300);
  assert.equal(c.valorParcela, 33330);
  assert.ok(c.liquido >= 300000);
});

test('calculadora valida entradas', () => {
  assert.throws(() => cobrarParaReceber(-1, 100), ErroDominio);
  assert.throws(() => cobrarParaReceber(100, 10000), ErroDominio);
  assert.throws(() => cobrarParaReceber(100, 100, 0), ErroDominio);
  assert.throws(() => cobrarParaReceber(100, 100, 25), ErroDominio);
  assert.throws(() => cobrarParaReceber(100.5, 100), ErroDominio);
});

test('dividirEmParcelas mantém o total', () => {
  assert.deepEqual(dividirEmParcelas(100, 3), [34, 33, 33]);
  assert.deepEqual(dividirEmParcelas(102000, 6), [17000, 17000, 17000, 17000, 17000, 17000]);
  for (let t = 0; t < 2000; t += 37) {
    for (const n of [1, 2, 5, 7, 12]) {
      assert.equal(dividirEmParcelas(t, n).reduce((a, b) => a + b, 0), t);
    }
  }
  assert.throws(() => dividirEmParcelas(100, 0), ErroDominio);
});

test('taxaDaForma', () => {
  const tabela = { debitoBps: 137, creditoBps: [315, 459, 529] };
  assert.equal(taxaDaForma(tabela, 'debito'), 137);
  assert.equal(taxaDaForma(tabela, 'credito', 1), 315);
  assert.equal(taxaDaForma(tabela, 'credito', 3), 529);
  assert.throws(() => taxaDaForma(tabela, 'credito', 4), ErroDominio);
});

test('simulação: débito e cada parcela do crédito, todas pagando pelo menos o desejado', async () => {
  const { simularCobranca, textoSimulacao } = await import('./taxas.ts');
  const { formatarReais } = await import('./dinheiro.ts');
  const linhas = simularCobranca(100000, { debitoBps: 199, creditoBps: [349, 499, 549] });
  assert.equal(linhas.length, 4);
  assert.deepEqual(linhas.map((l) => [l.forma, l.parcelas]), [['debito', 1], ['credito', 1], ['credito', 2], ['credito', 3]]);
  for (const l of linhas) {
    assert.ok(l.cobranca.liquido >= 100000);
    assert.equal(l.cobranca.valorParcela * l.parcelas, l.cobranca.bruto);
  }
  assert.equal(linhas[0]!.cobranca.bruto, 102030);
  const texto = textoSimulacao(linhas, formatarReais);
  assert.match(texto, /^Débito: R\$ 1\.020,30\nCrédito à vista: R\$ /);
  assert.match(texto, /\n3x de R\$ [\d.,]+ \(total R\$ [\d.,]+\)$/);
  assert.doesNotMatch(texto, /taxa|líquido/i);
});

test('sem repassar: o cliente paga o valor e a loja recebe o valor menos a taxa', async () => {
  const { cobrarAbsorvendo, simularCobrancaCom } = await import('./taxas.ts');
  const c = cobrarAbsorvendo(300000, 999, 10);
  assert.equal(c.bruto, 300000);
  assert.equal(c.valorParcela, 30000);
  assert.equal(c.primeiraParcela, 30000);
  assert.equal(c.liquido, 300000 - 29970);
  const resto = cobrarAbsorvendo(100, 315, 3);
  assert.deepEqual([resto.primeiraParcela, resto.valorParcela], [34, 33]);
  const tabela = { debitoBps: 137, creditoBps: [315, 459] };
  const sem = simularCobrancaCom(300000, tabela, false);
  assert.deepEqual(sem.map((l) => l.cobranca.bruto), [300000, 300000, 300000]);
  assert.deepEqual(simularCobrancaCom(300000, tabela, true), simularCobranca(300000, tabela));
});

test('rótulo, parcelas e mensagem para o cliente', async () => {
  const { cobrarAbsorvendo, mensagemSimulacao, rotuloLinhaSimulacao, textoParcelas } = await import('./taxas.ts');
  const { formatarReais } = await import('./dinheiro.ts');
  assert.equal(rotuloLinhaSimulacao({ forma: 'debito', parcelas: 1 }), 'Débito');
  assert.equal(rotuloLinhaSimulacao({ forma: 'credito', parcelas: 1 }), 'Crédito à vista');
  assert.equal(rotuloLinhaSimulacao({ forma: 'credito', parcelas: 10 }), 'Crédito 10x');
  assert.equal(textoParcelas(cobrarParaReceber(300000, 999, 1), formatarReais), null);
  assert.equal(textoParcelas(cobrarAbsorvendo(100, 315, 3), formatarReais), '1x de R$ 0,34 + 2x de R$ 0,33');
  const linha = { forma: 'credito' as const, parcelas: 10, bps: 999, cobranca: cobrarParaReceber(300000, 999, 10) };
  assert.equal(
    mensagemSimulacao({ descricao: 'iPhone 15 128 GB Preto', linha, aVista: 300000, formatar: formatarReais }),
    'iPhone 15 128 GB Preto · Crédito 10x: 10x de R$ 333,30 (total R$ 3.333,00). À vista no Pix: R$ 3.000,00.',
  );
  const debito = { forma: 'debito' as const, parcelas: 1, bps: 0, cobranca: cobrarAbsorvendo(300000, 0, 1) };
  assert.equal(mensagemSimulacao({ linha: debito, aVista: 300000, formatar: formatarReais }), 'Débito: R$ 3.000,00.');
  assert.doesNotMatch(mensagemSimulacao({ linha, aVista: null, formatar: formatarReais }), /taxa|recebe|Pix/i);
});
