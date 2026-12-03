import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LISTAS_PADRAO, TIPOS_LISTA, ehTipoLista, limparNomeItem, maximoNomeItem } from './listas.ts';
import { MOTIVOS_BAIXA_PADRAO } from './estoque.ts';

test('listas padrão do core e da migração 0047 (listas_padrao) são iguais', () => {
  const sql = readFileSync(new URL('../../db/migrations/0047_produto_outro_e_categoria.sql', import.meta.url), 'utf8');
  const bloco = /-- listas:inicio([\s\S]*?)-- listas:fim/.exec(sql);
  assert.ok(bloco, 'marcadores das listas não encontrados na migração');
  const doBanco = [...(bloco[1] ?? '').matchAll(/\('(\w+)',\s*(\d+),\s*'([^']+)'\)/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}`);
  const doCore = TIPOS_LISTA.flatMap((t) => LISTAS_PADRAO[t].map((nome, i) => `${t}|${i + 1}|${nome}`));
  assert.deepEqual(doBanco, doCore);
});

test('motivos de baixa padrão são os mesmos do estoque', () => {
  assert.deepEqual(LISTAS_PADRAO.motivo_baixa, MOTIVOS_BAIXA_PADRAO);
});

test('tipo de lista e nome de item', () => {
  assert.ok(ehTipoLista('defeito'));
  assert.ok(!ehTipoLista('qualquer'));
  assert.equal(limparNomeItem('  Tela   quebrada '), 'Tela quebrada');
  assert.equal(limparNomeItem(''), null);
  assert.equal(limparNomeItem('a'.repeat(61)), null);
  assert.equal(limparNomeItem(5), null);
  assert.equal(maximoNomeItem('marcador'), 30);
  assert.equal(maximoNomeItem('defeito'), 60);
  assert.equal(maximoNomeItem('categoria_produto'), 40);
  assert.ok(ehTipoLista('categoria_produto'));
  assert.equal(limparNomeItem('a'.repeat(31), maximoNomeItem('marcador')), null);
  assert.ok(ehTipoLista('marcador'));
});
