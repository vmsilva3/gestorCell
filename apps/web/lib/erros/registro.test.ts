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

test('o código dos links do cliente não fica no registro', () => {
  const cod = 'Ab3_dE-fGhIjKlMnOpQrStUvWxYz0123456789abcd';
  assert.equal(limparRota(`/r/${cod}`), '/r/…');
  assert.equal(limparRota(`https://gestorcell.vercel.app/acompanhar/${cod}?x=1`), '/acompanhar/…');
  assert.equal(limparRota(`/o/${cod}`), '/o/…');
  // telas da loja não mudam
  assert.equal(limparRota('/estoque/produtos'), '/estoque/produtos');
  assert.equal(limparRota('/recibo/0b6f0f1e-6d3a-4c1a-9f3e-1a2b3c4d5e6f'), '/recibo/0b6f0f1e-6d3a-4c1a-9f3e-1a2b3c4d5e6f');
  const r = lerRegistroErro({ mensagem: `Falhou ao abrir /r/${cod}`, pilha: `at https://x/acompanhar/${cod}:1:2`, rota: `/o/${cod}` }, null);
  assert.ok(r);
  assert.ok(!JSON.stringify(r).includes(cod));
  assert.equal(r.mensagem, 'Falhou ao abrir /r/…');
  assert.equal(r.pilha, 'at https://x/acompanhar/…:1:2');
});
