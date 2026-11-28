import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cifrar, decifrar, derivarChave } from './cifra.ts';

test('cifra e decifra; cada vez sai diferente; chave errada ou texto mexido não abre', () => {
  const k = derivarChave('segredo-do-servidor');
  const a = cifrar('1-4-7-8-9', k);
  const b = cifrar('1-4-7-8-9', k);
  assert.notEqual(a, b);
  assert.match(a, /^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
  assert.ok(!a.includes('1-4-7'));
  assert.equal(decifrar(a, k), '1-4-7-8-9');
  assert.throws(() => decifrar(a, derivarChave('outro')), /Não foi possível ler/);
  const [v, iv, c, t] = a.split('.');
  assert.throws(() => decifrar([v, iv, c!.slice(0, -2) + 'AA', t].join('.'), k), /Não foi possível ler/);
  assert.throws(() => decifrar('lixo', k), /Não foi possível ler/);
});
