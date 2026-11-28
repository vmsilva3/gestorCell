import { test } from 'node:test';
import assert from 'node:assert/strict';
import { temErros, validarMaquininha } from './regras.ts';

const form = (o: Record<string, string>) => (c: string) => o[c] ?? '';

test('maquininha válida: taxas em pontos-base e prazos padrão', () => {
  const { dados, erros } = validarMaquininha(form({ nome: '  Azul  ', debito: '1,99', parcelas: '3', credito_1: '3,49', credito_2: '4.99', credito_3: '5,49%' }));
  assert.equal(temErros(erros), false);
  assert.deepEqual(dados, { nome: 'Azul', debitoBps: 199, creditoBps: [349, 499, 549], prazoDebitoDias: 1, prazoCreditoDias: 30 });
});

test('erros apontam o campo e a parcela', () => {
  const { erros } = validarMaquininha(form({ nome: '', debito: 'x', parcelas: '2', credito_1: '3,49', credito_2: '', prazoCredito: '90' }));
  assert.match(erros.nome!, /nome/);
  assert.match(erros.debito!, /taxa do débito/);
  assert.deepEqual(Object.keys(erros.credito!), ['1']);
  assert.match(erros.credito![1]!, /2x/);
  assert.match(erros.prazoCredito!, /0 a 60/);
  assert.match(validarMaquininha(form({ nome: 'A', debito: '1', parcelas: '22' })).erros.parcelas!, /1 a 21/);
});
