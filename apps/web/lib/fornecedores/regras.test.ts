import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limparNome, rotularPessoas } from './regras.ts';

test('nome único fica como está; repetido ganha o fim do WhatsApp ou um número', () => {
  const r = rotularPessoas([
    { id: '1', nome: 'Maria Souza', whatsapp: '11987654321' },
    { id: '2', nome: 'maria souza', whatsapp: null },
    { id: '3', nome: 'João', whatsapp: null },
  ]);
  assert.deepEqual(r.map((o) => o.rotulo), ['Maria Souza · final 4321', 'maria souza · cadastro 2', 'João']);
});

test('limpa espaços do nome digitado', () => {
  assert.equal(limparNome('  Companhia   de energia '), 'Companhia de energia');
});
