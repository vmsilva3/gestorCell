import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chaveDoRascunhoEntrada } from '../entrada/rascunho.ts';
import { apagarRascunhos, CHAVE_RASCUNHO_ANTIGA, chaveDoRascunho } from './rascunho.ts';

test('cada loja e usuário têm o próprio rascunho', () => {
  assert.notEqual(chaveDoRascunho('loja1', 'ana'), chaveDoRascunho('loja1', 'bia'));
  assert.notEqual(chaveDoRascunho('loja1', 'ana'), chaveDoRascunho('loja2', 'ana'));
});

test('Sair apaga os rascunhos e não mexe no resto', () => {
  const dados = new Map([
    [CHAVE_RASCUNHO_ANTIGA, 'x'], [chaveDoRascunho('l', 'a'), 'x'], [chaveDoRascunho('l', 'b'), 'x'], [chaveDoRascunhoEntrada('l', 'a'), 'x'],
    ['gestorcell:vendas-guardadas:l:a', 'x'], ['gestorcell.tema', 'escuro'],
  ]);
  apagarRascunhos({
    get length() { return dados.size; },
    key: (i: number) => [...dados.keys()][i] ?? null,
    removeItem: (k: string) => { dados.delete(k); },
  });
  assert.deepEqual([...dados.keys()], ['gestorcell:vendas-guardadas:l:a', 'gestorcell.tema']);
});
