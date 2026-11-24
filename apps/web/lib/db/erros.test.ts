import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PostgresError } from 'postgres';
import { ErroDominio } from '@gestorcell/core';
import { ErroBancoInesperado, traduzirErroBanco } from './erros.ts';
import { lerInteiroSeguro } from './conexao.ts';

function erroPostgres(message: string, code = 'P0001'): PostgresError {
  return new PostgresError({ message, code });
}

test('erro com código vira ErroDominio com a mensagem do banco', () => {
  const r = traduzirErroBanco(erroPostgres('IMEI_DUPLICADO: já existe um aparelho em estoque com este IMEI'));
  assert.ok(r instanceof ErroDominio);
  assert.equal(r.codigo, 'IMEI_DUPLICADO');
  assert.equal(r.message, 'Já existe um aparelho em estoque com este IMEI');
});

test('código sem texto usa a mensagem padrão em português', () => {
  const r = traduzirErroBanco(erroPostgres('PERFIL_DONO_OBRIGATORIO', '22023'));
  assert.ok(r instanceof ErroDominio);
  assert.equal(r.codigo, 'PERFIL_DONO_OBRIGATORIO');
  assert.match(r.message, /perfil de dono/);
});

test('código desconhecido sem texto ainda dá mensagem útil', () => {
  const r = traduzirErroBanco(erroPostgres('ALGO_NOVO'));
  assert.ok(r instanceof ErroDominio);
  assert.equal(r.codigo, 'ALGO_NOVO');
  assert.match(r.message, /Confira os dados/);
});

test('erro do Postgres sem código não vaza detalhes', () => {
  const original = erroPostgres('duplicate key value violates unique constraint "usuario_auth_id"', '23505');
  const r = traduzirErroBanco(original);
  assert.ok(r instanceof ErroBancoInesperado);
  assert.equal(r.codigo, 'ERRO_INESPERADO');
  assert.doesNotMatch(r.message, /constraint|usuario_auth_id/);
  assert.equal(r.cause, original);
});

test('erro que não veio do banco passa como está', () => {
  const e = new TypeError('x');
  assert.equal(traduzirErroBanco(e), e);
});

test('bigint do banco vira inteiro seguro ou erro, nunca arredonda', () => {
  assert.equal(lerInteiroSeguro('123456'), 123456);
  assert.equal(lerInteiroSeguro('-500'), -500);
  assert.equal(lerInteiroSeguro('9007199254740991'), Number.MAX_SAFE_INTEGER);
  assert.throws(() => lerInteiroSeguro('9007199254740993'), /INTEIRO_GRANDE_DEMAIS/);
});
