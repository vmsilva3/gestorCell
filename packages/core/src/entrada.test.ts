import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EntradaInvalida, calcularEntrada, type ItemEntradaInformado } from './entrada.ts';
import { digitoLuhn } from './imei.ts';

function imei(base14: string): string {
  return base14 + digitoLuhn(base14);
}
const A = imei('35678123450987');
const B = imei('35112093887650');
const C = imei('35990012334455');

const item = (over: Partial<ItemEntradaInformado> = {}): ItemEntradaInformado => ({
  modeloId: 'iphone-15-128-preto',
  imei1: A,
  condicao: 'seminovo',
  bateria: 91,
  custo: 265000,
  ...over,
});

test('rateia o frete pelo custo e fecha o total da conta a pagar', () => {
  const r = calcularEntrada({
    moeda: 'BRL',
    custosExtras: 3500,
    margemAlvo: 2200,
    itens: [item(), item({ imei1: B, custo: 298000 })],
  });
  assert.equal(r.totalItens, 563000);
  assert.equal(r.total, 566500);
  assert.equal(r.itens.reduce((a, i) => a + i.custoExtra, 0), 3500);
  assert.deepEqual(r.itens.map((i) => i.custoTotal), [266647, 299853]);
  assert.ok(r.itens.every((i) => i.precoVenda !== null && i.precoVenda % 1000 === 0));
});

test('converte dólar pela cotação', () => {
  const r = calcularEntrada({ moeda: 'USD', cotacao4: 54321, custosExtras: 0, itens: [item({ custo: 50000 })] });
  assert.equal(r.itens[0]?.custo, 271605); // US$ 500,00 × 5,4321
});

test('mantém o preço informado e aceita aparelho só com número de série', () => {
  const r = calcularEntrada({
    moeda: 'BRL',
    custosExtras: 0,
    margemAlvo: 2200,
    itens: [item({ precoVenda: 339000 }), { modeloId: 'macbook-air-m2', serial: 'c02xk0p9q1', condicao: 'seminovo', custo: 450000 }],
  });
  assert.equal(r.itens[0]?.precoVenda, 339000);
  assert.equal(r.itens[1]?.serial, 'C02XK0P9Q1');
  assert.equal(r.itens[1]?.imei1, null);
});

test('junta todos os problemas, com a linha de cada um', () => {
  try {
    calcularEntrada({
      moeda: 'USD',
      custosExtras: -1,
      itens: [
        item(),
        item({ imei1: A }), // duplicado
        item({ imei1: '123', bateria: 120 }),
        { modeloId: '', condicao: 'seminovo', custo: -5 },
        item({ imei1: C, imei2: C }),
      ],
    });
    assert.fail('deveria ter falhado');
  } catch (e) {
    assert.ok(e instanceof EntradaInvalida);
    const codigos = e.problemas.map((p) => `${p.linha}:${p.codigo}`);
    for (const esperado of [
      '0:COTACAO_INVALIDA',
      '0:VALOR_NEGATIVO',
      '2:DUPLICADO_NA_LISTA',
      '3:IMEI_TAMANHO',
      '3:BATERIA_INVALIDA',
      '4:SEM_IDENTIFICADOR',
      '4:CUSTO_INVALIDO',
      '4:SEM_MODELO',
      '5:IMEI_REPETIDO',
    ]) {
      assert.ok(codigos.includes(esperado), `faltou ${esperado} em ${codigos.join(', ')}`);
    }
  }
});

test('IMEI 2 de um item igual ao IMEI 1 de outro também é duplicado', () => {
  assert.throws(
    () => calcularEntrada({ moeda: 'BRL', custosExtras: 0, itens: [item(), item({ imei1: B, imei2: A })] }),
    (e: unknown) => e instanceof EntradaInvalida && e.problemas.some((p) => p.linha === 2 && p.campo === 'imei2'),
  );
});

test('entrada vazia', () => {
  assert.throws(() => calcularEntrada({ moeda: 'BRL', custosExtras: 0, itens: [] }), EntradaInvalida);
});

test('aparelho sem IMEI entra como IMEI pendente só quando a entrada aceita', () => {
  const sem = { modeloId: 'iphone-13-128-estelar', condicao: 'seminovo' as const, custo: 100000 };
  assert.throws(() => calcularEntrada({ moeda: 'BRL', custosExtras: 0, itens: [sem] }), (e: unknown) => e instanceof EntradaInvalida && e.problemas.some((p) => p.codigo === 'SEM_IDENTIFICADOR'));
  const r = calcularEntrada({ moeda: 'BRL', custosExtras: 0, aceitarSemIdentificacao: true, itens: [sem, item()] });
  assert.equal(r.itens[0]!.imei1, null);
  assert.equal(r.itens[0]!.serial, null);
  // IMEI digitado errado continua sendo erro, mesmo aceitando sem IMEI
  assert.throws(() => calcularEntrada({ moeda: 'BRL', custosExtras: 0, aceitarSemIdentificacao: true, itens: [item({ imei1: '123' })] }), EntradaInvalida);
});
