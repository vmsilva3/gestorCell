import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio, formatarReais } from '@gestorcell/core';
import { buscaDeClienteValida, lerIndicadoPor, lerLinkAvaliacao, situacaoCrediarioCliente, tomOrigem } from './regras.ts';

test('cor do selo da origem', () => {
  assert.equal(tomOrigem('Indicação'), 'azul');
  assert.equal(tomOrigem('Instagram'), 'azul');
  assert.equal(tomOrigem('Tráfego pago'), 'leve');
  assert.equal(tomOrigem('Orgânico'), '');
  assert.equal(tomOrigem(null), '');
});

test('coluna do crediário na lista de clientes', () => {
  assert.deepEqual(situacaoCrediarioCliente({ atrasado: 34000, pagas: 1, parcelas: 3, abertas: 2 }, formatarReais), { texto: 'R$ 340,00 em atraso', atraso: true });
  assert.deepEqual(situacaoCrediarioCliente({ atrasado: 0, pagas: 2, parcelas: 6, abertas: 4 }, formatarReais), { texto: '2 de 6 pagas', atraso: false });
  assert.equal(situacaoCrediarioCliente({ atrasado: 0, pagas: 6, parcelas: 6, abertas: 0 }, formatarReais), null);
  assert.equal(situacaoCrediarioCliente({ atrasado: 0, pagas: 0, parcelas: 0, abertas: 0 }, formatarReais), null);
});

test('link de avaliação no Google: só https', () => {
  assert.equal(lerLinkAvaliacao(' https://g.page/r/abc/review '), 'https://g.page/r/abc/review');
  assert.equal(lerLinkAvaliacao(''), null);
  assert.throws(() => lerLinkAvaliacao('http://g.page/r/abc'), ErroDominio);
  assert.throws(() => lerLinkAvaliacao('javascript:alert(1)'), ErroDominio);
  assert.throws(() => lerLinkAvaliacao('g.page/r/abc'), ErroDominio);
});

test('quem indicou: pelo WhatsApp ou pelo nome', () => {
  assert.deepEqual(lerIndicadoPor('(21) 9 0000-0108'), { whatsapp: '21900000108' });
  assert.deepEqual(lerIndicadoPor('+55 21 90000-0108'), { whatsapp: '21900000108' });
  assert.deepEqual(lerIndicadoPor('  Henrique   Melo '), { nome: 'Henrique Melo' });
  assert.deepEqual(lerIndicadoPor('Loja 2'), { nome: 'Loja 2' });
  assert.equal(lerIndicadoPor('   '), null);
});

test('buscaDeClienteValida: 2 letras do nome ou 4 dígitos do WhatsApp', () => {
  for (const t of ['Ma', ' Zé ', '9876', '(11) 98']) assert.equal(buscaDeClienteValida(t), true, t);
  for (const t of ['', ' ', 'M', '(11) ', '987', '--']) assert.equal(buscaDeClienteValida(t), false, t);
});
