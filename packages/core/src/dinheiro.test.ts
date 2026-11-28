import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarReais, lerReais, percentualDe, ratear, somar } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

test('lerReais aceita os formatos que o lojista digita', () => {
  assert.equal(lerReais('1.234,56'), 123456);
  assert.equal(lerReais('1234,5'), 123450);
  assert.equal(lerReais('R$ 89'), 8900);
  assert.equal(lerReais('0,01'), 1);
  assert.equal(lerReais('-10,00'), -1000);
  assert.equal(lerReais('1.000.000,00'), 100000000);
});

test('lerReais rejeita formatos ambíguos em vez de adivinhar', () => {
  for (const t of ['1,234', '12.34', '1.23,00', 'abc', '', '1,2,3']) {
    assert.throws(() => lerReais(t), ErroDominio, t);
  }
});

test('formatarReais', () => {
  assert.equal(formatarReais(0), 'R$ 0,00');
  assert.equal(formatarReais(5), 'R$ 0,05');
  assert.equal(formatarReais(123456), 'R$ 1.234,56');
  assert.equal(formatarReais(-150), '-R$ 1,50');
  assert.equal(formatarReais(100000000), 'R$ 1.000.000,00');
  assert.throws(() => formatarReais(1.5), ErroDominio);
});

test('ler e formatar são inversos', () => {
  for (const v of [0, 1, 99, 100, 101, 999999, 123456789]) assert.equal(lerReais(formatarReais(v)), v);
});

test('percentualDe arredonda metade para cima e é simétrico', () => {
  assert.equal(percentualDe(10000, 315), 315);
  assert.equal(percentualDe(50, 100), 1); // 0,5 centavo → 1
  assert.equal(percentualDe(49, 100), 0);
  assert.equal(percentualDe(-50, 100), -1);
});

test('ratear nunca perde nem sobra centavo', () => {
  assert.deepEqual(ratear(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(ratear(3500, [318000, 298000]), [1807, 1693]);
  assert.deepEqual(ratear(0, [5, 5]), [0, 0]);
  assert.deepEqual(ratear(10, [0, 0]), [5, 5]);
  assert.deepEqual(ratear(1, [0, 7, 0]), [0, 1, 0]);
  // propriedade: soma sempre igual ao total, para vários casos
  let semente = 42;
  const aleatorio = (max: number) => {
    semente = (semente * 1103515245 + 12345) % 2147483648;
    return semente % max;
  };
  for (let n = 0; n < 500; n++) {
    const total = aleatorio(10_000_000);
    const pesos = Array.from({ length: 1 + aleatorio(30) }, () => aleatorio(1_000_000));
    const partes = ratear(total, pesos);
    assert.equal(somar(partes), total);
    assert.ok(partes.every((p) => p >= 0));
  }
});

test('ratear com valores muito grandes não estoura', () => {
  const partes = ratear(9_000_000_000_000, [3_000_000_000, 1]);
  assert.equal(somar(partes), 9_000_000_000_000);
});

test('ratear valida entradas', () => {
  assert.throws(() => ratear(-1, [1]), ErroDominio);
  assert.throws(() => ratear(10, []), ErroDominio);
  assert.deepEqual(ratear(0, []), []);
  assert.throws(() => ratear(10, [1.5]), ErroDominio);
  assert.throws(() => ratear(10, [-1, 2]), ErroDominio);
});

test('lerPercentual: vírgula, ponto, símbolo e limites', async () => {
  const { lerPercentual, formatarPercentualBps } = await import('./dinheiro.ts');
  assert.equal(lerPercentual('3,15'), 315);
  assert.equal(lerPercentual('3.15%'), 315);
  assert.equal(lerPercentual('12'), 1200);
  assert.equal(lerPercentual('0,5'), 50);
  assert.equal(lerPercentual(' 99,99 '), 9999);
  assert.throws(() => lerPercentual('3,155'), /formato 3,15/);
  assert.throws(() => lerPercentual('100'), /formato 3,15|99,99/);
  assert.throws(() => lerPercentual('abc'));
  assert.equal(formatarPercentualBps(315), '3,15');
  assert.equal(formatarPercentualBps(1200), '12,00');
  assert.equal(formatarPercentualBps(5), '0,05');
});
