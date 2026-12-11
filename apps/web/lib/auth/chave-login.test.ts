import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chaveDoLogin } from './chave-login.ts';

test('com a chave secreta e o endereço, repassa o endereço de quem tenta', () => {
  assert.deepEqual(chaveDoLogin('sb_publishable_x', 'sb_secret_y', '203.0.113.7'), { chave: 'sb_secret_y', headers: { 'sb-forwarded-for': '203.0.113.7' } });
});

test('sem chave secreta nova ou sem endereço, entra com a chave pública', () => {
  const publica = { chave: 'sb_publishable_x', headers: {} };
  assert.deepEqual(chaveDoLogin('sb_publishable_x', undefined, '203.0.113.7'), publica);
  // a chave antiga (service_role) não vale para repassar o endereço
  assert.deepEqual(chaveDoLogin('sb_publishable_x', 'eyJ.antiga', '203.0.113.7'), publica);
  assert.deepEqual(chaveDoLogin('sb_publishable_x', 'sb_secret_y', null), publica);
});
