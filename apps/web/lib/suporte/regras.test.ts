import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinoDuvida, linkSuporte, mensagemSuporte, numeroSuporte } from './regras.ts';

test('suporte: número só com DDD + 8 ou 9 dígitos; sem ele, nada de botão', () => {
  assert.equal(numeroSuporte(undefined), null);
  assert.equal(numeroSuporte(''), null);
  assert.equal(numeroSuporte('(11) 98765-4321'), null);
  assert.equal(numeroSuporte('5511987654321'), null);
  assert.equal(numeroSuporte(' 1133334444 '), '1133334444');
  assert.equal(linkSuporte(undefined, { loja: 'Loja' }), null);
  assert.equal(linkSuporte('abc', { loja: 'Loja', usuario: 'Ana' }), null);
});

test('suporte: link do WhatsApp com 55 e a mensagem com loja e usuário', () => {
  const l = linkSuporte('11987654321', { loja: 'Loja Centro', usuario: 'Ana Souza' });
  assert.match(l!, /^https:\/\/wa\.me\/5511987654321\?text=/);
  assert.equal(decodeURIComponent(l!.split('text=')[1]!), 'Olá! Sou Ana Souza, da loja Loja Centro, e preciso de ajuda com o Givtec.');
});

test('suporte: mensagem sem usuário, com código do erro e sem texto estranho', () => {
  assert.equal(mensagemSuporte({ loja: 'Loja X' }), 'Olá! Sou da loja Loja X, e preciso de ajuda com o Givtec.');
  assert.equal(
    mensagemSuporte({ loja: 'Loja X', usuario: 'Bia', codigo: '2894712345' }),
    'Olá! Sou Bia, da loja Loja X, e preciso de ajuda com o Givtec. Apareceu um erro com o código 2894712345.',
  );
  // código fora do formato (texto livre) não entra
  assert.doesNotMatch(mensagemSuporte({ loja: 'L', codigo: 'erro com espaço' }), /código/);
  // quebras de linha e nome comprido são aparados
  assert.equal(mensagemSuporte({ loja: '  Loja\n\nNova ', usuario: 'Zé\tda Silva' }), 'Olá! Sou Zé da Silva, da loja Loja Nova, e preciso de ajuda com o Givtec.');
  assert.ok(mensagemSuporte({ loja: 'L'.repeat(300) }).length < 160);
  assert.match(mensagemSuporte({ loja: ' ' }), /loja minha loja/);
});

test('página de venda: WhatsApp com a mensagem pronta; sem número, volta para as dúvidas', () => {
  const l = new URL(destinoDuvida('11900000000'));
  assert.equal(l.origin + l.pathname, 'https://wa.me/5511900000000');
  assert.equal(l.searchParams.get('text'), 'Oi, quero saber mais sobre o Givtec');
  for (const semNumero of [undefined, '', 'abc', '5511900000000']) assert.equal(destinoDuvida(semNumero), '/#duvidas');
});
