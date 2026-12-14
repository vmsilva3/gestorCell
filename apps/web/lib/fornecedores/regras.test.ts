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

test('homônimos com o mesmo final de telefone têm opções distintas', () => {
  const opcoes = rotularPessoas([
    { id: '1', nome: 'Ana', whatsapp: '11911114321' },
    { id: '2', nome: 'Ana', whatsapp: '21922224321' },
  ]);
  for (const opcao of opcoes) {
    assert.equal(opcoes.find(o => o.rotulo === opcao.rotulo)?.id, opcao.id);
  }
});
