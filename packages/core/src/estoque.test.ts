import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STATUS_EM_ESTOQUE, STATUS_ITEM, TRANSICOES, estaEmEstoque, validarTransicao } from './estoque.ts';
import { ErroDominio } from './erros.ts';

test('transições válidas e inválidas', () => {
  validarTransicao('em_revisao', 'disponivel');
  validarTransicao('disponivel', 'vendido');
  validarTransicao('vendido', 'devolvido');
  validarTransicao('disponivel', 'disponivel');
  assert.throws(() => validarTransicao('vendido', 'disponivel'), ErroDominio);
  assert.throws(() => validarTransicao('baixado', 'disponivel'), ErroDominio);
});

test('baixa exige motivo', () => {
  assert.throws(() => validarTransicao('disponivel', 'baixado'), /motivo/);
  assert.throws(() => validarTransicao('disponivel', 'baixado', '  '), /motivo/);
  validarTransicao('disponivel', 'baixado', 'Perda');
});

test('em estoque', () => {
  assert.equal(estaEmEstoque('disponivel'), true);
  assert.equal(estaEmEstoque('vendido'), false);
  assert.equal(estaEmEstoque('baixado'), false);
});

test('a tabela de transições do banco é a mesma do código', () => {
  const sql = readFileSync(new URL('../../db/migrations/0001_fundacao.sql', import.meta.url), 'utf8');
  const bloco = /-- transicoes:inicio([\s\S]*?)-- transicoes:fim/.exec(sql);
  assert.ok(bloco, 'bloco de transições não encontrado na migração');
  const doBanco = new Set([...(bloco[1] ?? '').matchAll(/\('(\w+)',\s*'(\w+)'\)/g)].map((m) => `${m[1]}>${m[2]}`));
  const doCodigo = new Set(STATUS_ITEM.flatMap((de) => TRANSICOES[de].map((para) => `${de}>${para}`)));
  assert.deepEqual([...doBanco].sort(), [...doCodigo].sort());

  const emEstoque = /status_em_estoque\(\)[\s\S]*?ARRAY\[([^\]]+)\]/.exec(sql);
  assert.ok(emEstoque, 'função status_em_estoque não encontrada');
  const lista = [...(emEstoque[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual([...lista].sort(), [...STATUS_EM_ESTOQUE].sort());
});
