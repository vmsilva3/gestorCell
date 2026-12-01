import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerTermo } from './regras.ts';

test('pouco texto não procura; texto comum escapa curingas', () => {
  for (const t of ['', ' ', 'a', null, undefined]) assert.equal(lerTermo(t), null);
  const t = lerTermo('  iphone   13 ')!;
  assert.deepEqual([t.texto, t.padrao, t.numero, t.digitos, t.so], ['iphone 13', '%iphone 13%', null, '', null]);
  assert.equal(lerTermo('100%')!.padrao, '%100\\%%');
});

test('número da venda e da OS, com e sem prefixo', () => {
  const n = (x: string) => { const t = lerTermo(x)!; return [t.numero, t.so]; };
  assert.deepEqual(n('7'), [7, null]);
  assert.deepEqual(n('#1262'), [1262, null]);
  assert.deepEqual(n('VD 001262'), [1262, 'venda']);
  assert.deepEqual(n('venda 12'), [12, 'venda']);
  assert.deepEqual(n('os #490'), [490, 'os']);
  assert.deepEqual(n('osvaldo'), [null, null]);
});

test('IMEI bipado com espaços e telefone com máscara viram dígitos', () => {
  const imei = lerTermo('35 200856 000040 5')!;
  assert.deepEqual([imei.digitos, imei.codigo, imei.numero], ['352008560000405', '352008560000405', null]);
  assert.equal(lerTermo('(21) 90000-0105')!.digitos, '21900000105');
  assert.equal(lerTermo('123')!.digitos, '');
});
