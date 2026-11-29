import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerDiasGarantiaReparo, lerLaudo, termoGarantiaReparo } from './entrega.ts';
import { ErroDominio } from './erros.ts';

test('garantia do reparo: dias inteiros de 0 a 3650', () => {
  assert.equal(lerDiasGarantiaReparo('90'), 90);
  assert.equal(lerDiasGarantiaReparo(''), 0);
  assert.throws(() => lerDiasGarantiaReparo('-1'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'GARANTIA_INVALIDA');
  assert.throws(() => lerDiasGarantiaReparo('1,5'), ErroDominio);
  assert.throws(() => lerDiasGarantiaReparo('4000'), ErroDominio);
});

test('laudo: vazio vira nulo, longo é recusado', () => {
  assert.equal(lerLaudo('  '), null);
  assert.equal(lerLaudo(' Troca do conector '), 'Troca do conector');
  assert.throws(() => lerLaudo('x'.repeat(1001)), ErroDominio);
});

test('termo de garantia do reparo com e sem garantia', () => {
  assert.match(termoGarantiaReparo({ loja: 'Loja X', dias: 90, ate: '27/02/2027' })[0]!, /90 dias, até 27\/02\/2027/);
  assert.equal(termoGarantiaReparo({ loja: 'Loja X', dias: 0, ate: null }).length, 1);
});
