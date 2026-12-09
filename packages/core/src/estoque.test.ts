import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { STATUS_EM_ESTOQUE, STATUS_ITEM, TRANSICOES, baixaDoSistema, estaEmEstoque, validarEstornoBaixa, validarTransicao } from './estoque.ts';
import { ErroDominio } from './erros.ts';

test('transições válidas e inválidas', () => {
  validarTransicao('em_revisao', 'disponivel');
  validarTransicao('disponivel', 'vendido');
  validarTransicao('vendido', 'devolvido');
  validarTransicao('disponivel', 'disponivel');
  assert.throws(() => validarTransicao('vendido', 'disponivel'), ErroDominio);
  assert.throws(() => validarTransicao('baixado', 'disponivel'), ErroDominio);
});

test('estorno da baixa: volta em revisão, com motivo, e não vale para baixa do sistema', () => {
  assert.throws(() => validarTransicao('baixado', 'em_revisao'), /estornada/);
  validarTransicao('baixado', 'em_revisao', 'Achado no balcão');
  assert.equal(validarEstornoBaixa('baixado', 'Perda: caiu', '  Achado   no balcão '), 'Achado no balcão');
  assert.equal(validarEstornoBaixa('baixado', 'Balanço: não encontrado', 'Estava na vitrine'), 'Estava na vitrine');
  assert.throws(() => validarEstornoBaixa('baixado', 'Perda', '   '), (e: unknown) => e instanceof ErroDominio && e.codigo === 'MOTIVO_OBRIGATORIO');
  assert.throws(() => validarEstornoBaixa('disponivel', null, 'x'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'APARELHO_NAO_BAIXADO');
  assert.throws(() => validarEstornoBaixa('baixado', 'Devolvido ao cliente: cancelamento da venda #12', 'x'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'BAIXA_DO_SISTEMA');
  assert.throws(() => validarEstornoBaixa('baixado', 'Compra desfeita: errei o valor', 'x'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'BAIXA_DO_SISTEMA');
  assert.equal(baixaDoSistema('Perda: Devolvido ao cliente:'), false);
  assert.equal(validarEstornoBaixa('baixado', 'Perda', 'x'.repeat(400)).length, 300);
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
  // a 0001 cria a tabela; migrações seguintes podem acrescentar linhas no mesmo formato
  const pasta = new URL('../../db/migrations/', import.meta.url);
  const sql = readFileSync(new URL('0001_fundacao.sql', pasta), 'utf8');
  const blocos = readdirSync(pasta).filter((a) => /^\d{4}_.*\.sql$/.test(a)).sort()
    .flatMap((a) => [...readFileSync(new URL(a, pasta), 'utf8').matchAll(/-- transicoes:inicio([\s\S]*?)-- transicoes:fim/g)].map((b) => b[1] ?? ''));
  assert.ok(blocos.length > 0, 'bloco de transições não encontrado na migração');
  const doBanco = new Set(blocos.flatMap((b) => [...b.matchAll(/\('(\w+)',\s*'(\w+)'\)/g)].map((m) => `${m[1]}>${m[2]}`)));
  const doCodigo = new Set(STATUS_ITEM.flatMap((de) => TRANSICOES[de].map((para) => `${de}>${para}`)));
  assert.deepEqual([...doBanco].sort(), [...doCodigo].sort());

  const emEstoque = /status_em_estoque\(\)[\s\S]*?ARRAY\[([^\]]+)\]/.exec(sql);
  assert.ok(emEstoque, 'função status_em_estoque não encontrada');
  const lista = [...(emEstoque[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual([...lista].sort(), [...STATUS_EM_ESTOQUE].sort());
});
