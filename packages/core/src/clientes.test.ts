import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aniversarioNoPeriodo, diasAteAniversario, formatarAniversario, idade, lerAniversario, mensagemAniversario, mensagemPosVenda } from './clientes.ts';
import { ErroDominio } from './erros.ts';

const hoje = '2026-11-29';

test('aniversário com e sem ano', () => {
  assert.equal(lerAniversario('15/03/1990', hoje), '1990-03-15');
  assert.equal(lerAniversario('15/03', hoje), '1904-03-15');
  assert.equal(lerAniversario('29/02', hoje), '1904-02-29');
  assert.equal(lerAniversario('1990-03-15', hoje), '1990-03-15');
  assert.equal(lerAniversario('', hoje), null);
  assert.throws(() => lerAniversario('31/02', hoje), ErroDominio);
  assert.throws(() => lerAniversario('15/03/2030', hoje), ErroDominio);
  assert.throws(() => lerAniversario('março', hoje), ErroDominio);
  assert.equal(formatarAniversario('1904-03-15'), '15/03');
  assert.equal(formatarAniversario('1990-03-15'), '15/03/1990');
});

test('dias até o aniversário, período e idade', () => {
  assert.equal(diasAteAniversario('1990-11-29', hoje), 0);
  assert.equal(diasAteAniversario('1990-12-01', hoje), 2);
  assert.equal(diasAteAniversario('1990-11-28', hoje), 364);
  assert.equal(diasAteAniversario('1904-02-29', '2027-02-27'), 1);
  assert.ok(aniversarioNoPeriodo('1990-11-29', hoje, 'dia'));
  assert.ok(aniversarioNoPeriodo('1990-12-05', hoje, 'semana'));
  assert.ok(!aniversarioNoPeriodo('1990-12-06', hoje, 'semana'));
  assert.ok(aniversarioNoPeriodo('1990-11-02', hoje, 'mes'));
  assert.equal(idade('1990-11-30', hoje), 35);
  assert.equal(idade('1990-11-29', hoje), 36);
  assert.equal(idade('1904-03-15', hoje), null);
});

test('mensagens de pós-venda e aniversário', () => {
  assert.match(mensagemPosVenda({ cliente: 'Maria Souza', loja: 'Loja X', dias: 7, produto: 'iPhone 13' }), /^Olá, Maria! Aqui é da Loja X\. .*o iPhone 13/);
  assert.match(mensagemPosVenda({ cliente: 'Ana', loja: 'L', dias: 90, produto: null }), /revisão/);
  assert.match(mensagemAniversario({ cliente: 'João Lima', loja: 'Loja X' }), /^Olá, João!.*feliz aniversário/);
});
