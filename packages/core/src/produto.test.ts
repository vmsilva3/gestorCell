import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from './erros.ts';
import { custoMedioPonderado, lerCodigoBarras, lerContagem, lerQuantidade, situacaoSaldo } from './produto.ts';

test('custo médio ponderado', () => {
  // 10 a R$ 10,00 + 5 a R$ 13,00 = R$ 11,00
  assert.equal(custoMedioPonderado(10, 1000, 5, 1300), 1100);
  // arredonda ao centavo: (3×1000 + 1×1001)/4 = 1000,25 → 1000
  assert.equal(custoMedioPonderado(3, 1000, 1, 1001), 1000);
  // (1×1000 + 1×1001)/2 = 1000,5 → 1001 (metade para cima)
  assert.equal(custoMedioPonderado(1, 1000, 1, 1001), 1001);
  // sem saldo, vale o custo da entrada
  assert.equal(custoMedioPonderado(0, 999, 7, 1500), 1500);
  assert.equal(custoMedioPonderado(-2, 999, 7, 1500), 1500);
  assert.throws(() => custoMedioPonderado(1, 1000, 0, 1000), ErroDominio);
  assert.throws(() => custoMedioPonderado(1, 10.5, 1, 1000), ErroDominio);
});

test('quantidade e contagem', () => {
  assert.equal(lerQuantidade(' 12 '), 12);
  for (const ruim of ['0', '-1', '1,5', '', 'abc', '100000']) assert.throws(() => lerQuantidade(ruim), ErroDominio);
  assert.equal(lerContagem('0'), 0);
  assert.equal(lerContagem('37'), 37);
  assert.throws(() => lerContagem('-3'), ErroDominio);
});

test('código de barras', () => {
  assert.equal(lerCodigoBarras(' 7891234567895 '), '7891234567895');
  assert.equal(lerCodigoBarras('cap-ip13'), 'CAP-IP13');
  assert.equal(lerCodigoBarras(''), null);
  assert.throws(() => lerCodigoBarras('12'), ErroDominio);
  assert.throws(() => lerCodigoBarras('código!'), ErroDominio);
});

test('situação do saldo', () => {
  assert.equal(situacaoSaldo(0, 5), 'zerado');
  assert.equal(situacaoSaldo(3, 5), 'abaixo');
  assert.equal(situacaoSaldo(5, 5), 'ok');
  assert.equal(situacaoSaldo(1, 0), 'ok');
});
