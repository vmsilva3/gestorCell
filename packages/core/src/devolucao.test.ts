import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limiteDeReembolso, valorDaDevolucao } from './devolucao.ts';
import { ErroDominio } from './erros.ts';

const capas = { total: 10000, quantidade: 3, custoUnitario: 1500, devolvidaQtd: 0, devolvidoValor: 0 };

test('devolve na proporção do que foi pago (com desconto) e a última unidade fecha os centavos', () => {
  assert.deepEqual(valorDaDevolucao(capas, 1), { valor: 3333, custo: 1500 });
  assert.deepEqual(valorDaDevolucao({ ...capas, devolvidaQtd: 1, devolvidoValor: 3333 }, 1), { valor: 3333, custo: 1500 });
  assert.deepEqual(valorDaDevolucao({ ...capas, devolvidaQtd: 2, devolvidoValor: 6666 }, 1), { valor: 3334, custo: 1500 });
  assert.deepEqual(valorDaDevolucao(capas, 3), { valor: 10000, custo: 4500 });
});

test('aparelho (uma unidade) devolve o total da linha', () => {
  assert.deepEqual(valorDaDevolucao({ total: 279980, quantidade: 1, custoUnitario: 220000, devolvidaQtd: 0, devolvidoValor: 0 }, 1), { valor: 279980, custo: 220000 });
});

test('não devolve mais do que resta nem quantidade inválida', () => {
  assert.throws(() => valorDaDevolucao(capas, 4), (e: unknown) => e instanceof ErroDominio && e.codigo === 'DEVOLUCAO_ACIMA');
  assert.throws(() => valorDaDevolucao({ ...capas, devolvidaQtd: 3, devolvidoValor: 10000 }, 1), /já foi todo devolvido/);
  assert.throws(() => valorDaDevolucao(capas, 0), (e: unknown) => e instanceof ErroDominio && e.codigo === 'DEVOLUCAO_QUANTIDADE');
  assert.throws(() => valorDaDevolucao(capas, 1.5), ErroDominio);
});

test('limite de reembolso: o que entrou em dinheiro, Pix ou cartão menos o já devolvido', () => {
  assert.equal(limiteDeReembolso(50000, 20000), 30000);
  assert.equal(limiteDeReembolso(10000, 20000), 0);
});

test('entrega de OS: devolve o valor pago, mas a peça não volta ao estoque (custo zero)', () => {
  const peca = { total: 6000, quantidade: 1, custoUnitario: 2500, devolvidaQtd: 0, devolvidoValor: 0 };
  assert.deepEqual(valorDaDevolucao(peca, 1, false), { valor: 6000, custo: 0 });
  assert.deepEqual(valorDaDevolucao(peca, 1), { valor: 6000, custo: 2500 });
});
