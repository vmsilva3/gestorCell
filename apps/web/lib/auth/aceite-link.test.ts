import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinoDoLink, textoDoLink, tipoDeLink, tokenValido } from './aceite-link.ts';

test('tipoDeLink aceita só tipos conhecidos', () => {
  assert.equal(tipoDeLink('invite'), 'invite');
  assert.equal(tipoDeLink('signup'), 'signup');
  assert.equal(tipoDeLink('admin'), null);
  assert.equal(tipoDeLink(undefined), null);
});

test('tokenValido recusa lixo', () => {
  assert.ok(tokenValido('a1b2c3d4e5f6a1b2c3d4'));
  for (const ruim of ['', 'curto', '<script>alert(1)</script>', 'a b c d e f g h', null, 42]) assert.ok(!tokenValido(ruim));
});

test('destino: convite e senha nova vão criar senha; o resto conclui o cadastro', () => {
  assert.equal(destinoDoLink('invite'), '/definir-senha');
  assert.equal(destinoDoLink('recovery'), '/definir-senha');
  assert.equal(destinoDoLink('signup'), '/concluir-cadastro');
});

test('textoDoLink tem botão para cada tipo', () => {
  assert.equal(textoDoLink('invite').botao, 'Aceitar convite');
  assert.equal(textoDoLink('signup').botao, 'Confirmar e-mail');
});
