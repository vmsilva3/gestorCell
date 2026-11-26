import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerRegistroErro, limparRota } from './registro.ts';

test('rota sem domínio nem parâmetros', () => {
  assert.equal(limparRota('/estoque?busca=3520'), '/estoque');
  assert.equal(limparRota('https://gestorcell.vercel.app/entrar?volta=/x'), '/entrar');
  assert.equal(limparRota(5), '/');
});

test('registro válido, cortado nos limites e sem caracteres de controle', () => {
  const r = lerRegistroErro({ mensagem: `Falhou\u0000 ${'x'.repeat(2000)}`, rota: '/entrar', pilha: 'a\nb', digest: '123', idioma: 'en' }, 'Mozilla/5.0 Edg/131');
  assert.ok(r);
  assert.equal(r.mensagem.length, 1000);
  assert.ok(!r.mensagem.includes('\u0000'));
  assert.equal(r.pilha, 'a\nb');
  assert.equal(r.digest, '123');
  assert.equal(r.idioma, 'en');
  assert.equal(r.navegador, 'Mozilla/5.0 Edg/131');
});

test('sem mensagem ou corpo inválido não grava; digest estranho é descartado', () => {
  assert.equal(lerRegistroErro({ rota: '/' }, null), null);
  assert.equal(lerRegistroErro('texto', null), null);
  assert.equal(lerRegistroErro({ mensagem: 'x', digest: '<script>' }, null)?.digest, null);
});
