import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirConfig, mensagemConfig } from './config.ts';

const completa = {
  NODE_ENV: 'production',
  NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
  DATABASE_URL: 'postgresql://gestorcell_web.abc:s%40nha@host:6543/postgres',
  APP_URL: 'https://app.exemplo.com.br',
  SUPABASE_SECRET_KEY: 'sb_secret_x',
};

const variaveis = (env: Record<string, string | undefined>) => conferirConfig(env).map((p) => p.variavel);

test('configuração completa não tem problemas', () => {
  assert.deepEqual(conferirConfig(completa), []);
});

test('aponta cada variável que falta', () => {
  assert.deepEqual(variaveis({ NODE_ENV: 'production' }),
    ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'DATABASE_URL', 'SUPABASE_SECRET_KEY', 'APP_URL']);
  assert.deepEqual(variaveis({ ...completa, NODE_ENV: 'development', SUPABASE_SECRET_KEY: undefined }), []);
  assert.deepEqual(variaveis({ ...completa, DATABASE_URL: '   ' }), ['DATABASE_URL']);
});

test('APP_URL só é obrigatória em produção', () => {
  assert.deepEqual(variaveis({ ...completa, NODE_ENV: 'development', APP_URL: undefined }), []);
  assert.deepEqual(variaveis({ ...completa, APP_URL: undefined }), ['APP_URL']);
  assert.deepEqual(variaveis({ ...completa, NODE_ENV: 'development', APP_URL: 'nao-e-url' }), ['APP_URL']);
});

test('recusa o usuário postgres na conexão do app', () => {
  const r = conferirConfig({ ...completa, DATABASE_URL: 'postgresql://postgres.abc:x@host:6543/postgres' });
  assert.equal(r.length, 1);
  assert.match(r[0]?.problema ?? '', /gestorcell_web/);
  assert.deepEqual(variaveis({ ...completa, DATABASE_URL: 'postgresql://postgres:x@localhost:5432/db' }), ['DATABASE_URL']);
});

test('formatos inválidos', () => {
  assert.deepEqual(variaveis({ ...completa, DATABASE_URL: 'mysql://u:p@h/db' }), ['DATABASE_URL']);
  assert.deepEqual(variaveis({ ...completa, NEXT_PUBLIC_SUPABASE_URL: 'abc.supabase.co' }), ['NEXT_PUBLIC_SUPABASE_URL']);
});

test('Stripe: opcional, mas as duas chaves juntas e no formato certo', () => {
  assert.deepEqual(variaveis({ ...completa, STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x' }), []);
  assert.deepEqual(variaveis({ ...completa, STRIPE_SECRET_KEY: 'sk_test_x' }), ['STRIPE_WEBHOOK_SECRET']);
  assert.deepEqual(variaveis({ ...completa, STRIPE_WEBHOOK_SECRET: 'whsec_x' }), ['STRIPE_SECRET_KEY']);
  assert.deepEqual(variaveis({ ...completa, STRIPE_SECRET_KEY: 'pk_live_x', STRIPE_WEBHOOK_SECRET: 'x' }), ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']);
});

test('mensagem lista os problemas e diz o que fazer', () => {
  const m = mensagemConfig([{ variavel: 'APP_URL', problema: 'não configurada' }]);
  assert.match(m, /configuração incompleta/);
  assert.match(m, /APP_URL: não configurada/);
  assert.match(m, /\.env\.example/);
});
