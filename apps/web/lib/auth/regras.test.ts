import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from '@gestorcell/core';
import { caminhoSeguro, ehRotaPublica, garantirPermissao, mensagemErroLogin } from './regras.ts';

test('caminhoSeguro aceita só caminho interno', () => {
  assert.equal(caminhoSeguro('/estoque'), '/estoque');
  assert.equal(caminhoSeguro('/estoque?busca=3520&x=1'), '/estoque?busca=3520&x=1');
  assert.equal(caminhoSeguro('/estoque#topo'), '/estoque');
  for (const ruim of ['https://golpe.com', '//golpe.com', '/\\golpe.com', '\\\\golpe.com', 'javascript:alert(1)',
    'estoque', '', '/\u0000x', '/a\nb', 42, undefined, null, '/'.padEnd(600, 'a')]) {
    assert.equal(caminhoSeguro(ruim), '/', `deveria recusar ${JSON.stringify(ruim)}`);
  }
});

test('caminhoSeguro não volta para a própria tela de entrar', () => {
  assert.equal(caminhoSeguro('/entrar'), '/');
  assert.equal(caminhoSeguro('/entrar?volta=/x'), '/');
  assert.equal(caminhoSeguro('/entrada'), '/entrada');
});

test('rotas públicas', () => {
  assert.ok(ehRotaPublica('/entrar'));
  assert.ok(ehRotaPublica('/api/saude'));
  // recibo pelo link do cliente abre sem login; o resto que começa com /r não
  assert.ok(ehRotaPublica('/r/abc'));
  assert.ok(!ehRotaPublica('/recibo/abc'));
  assert.ok(ehRotaPublica('/o/abc'));
  assert.ok(!ehRotaPublica('/vendas/orcamentos'));
  assert.ok(ehRotaPublica('/criar-conta'));
  assert.ok(ehRotaPublica('/auth/confirmar'));
  assert.ok(ehRotaPublica('/auth/convite'));
  assert.ok(ehRotaPublica('/auth/aceitar'));
  assert.ok(ehRotaPublica('/esqueci-senha'));
  // termos e privacidade abrem sem login (lidos antes de criar a conta)
  assert.ok(ehRotaPublica('/termos'));
  assert.ok(ehRotaPublica('/privacidade'));
  assert.ok(!ehRotaPublica('/termos-compra'));
  assert.ok(!ehRotaPublica('/definir-senha'));
  assert.ok(!ehRotaPublica('/concluir-cadastro'));
  assert.ok(!ehRotaPublica('/'));
  // a página de venda (public/site) abre sem login; "/" a mostra pelo proxy
  assert.ok(ehRotaPublica('/site/index.html'));
  assert.ok(!ehRotaPublica('/sites'));
  assert.ok(!ehRotaPublica('/entrarx'));
  assert.ok(!ehRotaPublica('/estoque'));
});

test('garantirPermissao confere com pode() do core', () => {
  assert.doesNotThrow(() => garantirPermissao(['estoque.ver'], 'estoque.ver'));
  assert.throws(
    () => garantirPermissao(['estoque.ver'], 'estoque.entrada'),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'SEM_PERMISSAO',
  );
  assert.throws(() => garantirPermissao([], 'inicio.ver'), ErroDominio);
});

test('mensagens de erro do login em português', () => {
  assert.match(mensagemErroLogin('invalid_credentials'), /E-mail ou senha não conferem/);
  assert.match(mensagemErroLogin('email_not_confirmed'), /Confirme seu e-mail/);
  assert.match(mensagemErroLogin(undefined), /Tente de novo/);
});
