import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from '@gestorcell/core';
import { juntarSugestoes, lerPrecoNovo, lerStatusManual, montarMotivoBaixa, podeDarBaixa, transicoesManuais } from './regras.ts';

test('transições manuais seguem a tabela do core, sem venda nem baixa', () => {
  assert.deepEqual(transicoesManuais('disponivel'), ['reservado', 'em_revisao', 'em_conserto']);
  assert.deepEqual(transicoesManuais('em_revisao'), ['disponivel', 'em_conserto']);
  assert.deepEqual(transicoesManuais('vendido'), []);
  assert.deepEqual(transicoesManuais('baixado'), []);
});

test('baixa só onde a tabela permite', () => {
  assert.ok(podeDarBaixa('disponivel'));
  assert.ok(podeDarBaixa('em_revisao'));
  assert.ok(!podeDarBaixa('vendido'));
  assert.ok(!podeDarBaixa('baixado'));
});

test('status pedido fora das transições manuais é recusado', () => {
  assert.equal(lerStatusManual('disponivel', 'em_revisao'), 'em_revisao');
  for (const ruim of ['vendido', 'baixado', 'disponivel', 'xx', 5, undefined]) {
    assert.throws(() => lerStatusManual('disponivel', ruim), (e: unknown) => e instanceof ErroDominio && e.codigo === 'TRANSICAO_INVALIDA');
  }
});

test('motivo da baixa: padrão obrigatório, observação opcional e limpa', () => {
  assert.equal(montarMotivoBaixa('Perda', '  caiu   na bancada '), 'Perda: caiu na bancada');
  assert.equal(montarMotivoBaixa('Roubo', ''), 'Roubo');
  assert.throws(() => montarMotivoBaixa('Qualquer', 'x'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'BAIXA_SEM_MOTIVO');
  assert.equal(montarMotivoBaixa('Balanço', 'a'.repeat(400)).length, 'Balanço: '.length + 300);
  // lista da loja
  assert.equal(montarMotivoBaixa('Garantia', '', ['Garantia', 'Perda']), 'Garantia');
  assert.throws(() => montarMotivoBaixa('Roubo', '', ['Garantia', 'Perda']), ErroDominio);
});

test('preço novo', () => {
  assert.equal(lerPrecoNovo('3.190,00'), 319000);
  assert.equal(lerPrecoNovo(''), null);
  assert.equal(lerPrecoNovo(undefined), null);
  assert.throws(() => lerPrecoNovo('-10'), ErroDominio);
  assert.throws(() => lerPrecoNovo('abc'), ErroDominio);
});

test('marcadores do aparelho: inclui sem repetir, tira e limita', async () => {
  const { mudarMarcadores } = await import('./regras.ts');
  assert.deepEqual(mudarMarcadores([], 'incluir', '  Bateria   trocada '), ['Bateria trocada']);
  assert.deepEqual(mudarMarcadores(['Bateria trocada'], 'incluir', 'bateria TROCADA'), ['Bateria trocada']);
  assert.deepEqual(mudarMarcadores(['Bateria trocada', 'Instagram'], 'tirar', 'instagram'), ['Bateria trocada']);
  assert.throws(() => mudarMarcadores([], 'incluir', ''), /Escreva o marcador/);
  assert.throws(() => mudarMarcadores([], 'incluir', 'x'.repeat(31)), /30 letras/);
  assert.throws(() => mudarMarcadores(Array.from({ length: 10 }, (_, n) => `m${n}`), 'incluir', 'novo'), /no máximo 10/);
});

test('sugestões de marcador: lista da loja primeiro, usadas depois, sem repetir', () => {
  assert.deepEqual(juntarSugestoes(['Vitrine', 'Bateria trocada'], ['bateria trocada', 'Caixa original']), ['Vitrine', 'Bateria trocada', 'Caixa original']);
  assert.deepEqual(juntarSugestoes([], []), []);
});
