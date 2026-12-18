import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { faixaDoSha1, MENSAGEM_SENHA_VAZADA, senhaVazada, vezesNaFaixa } from './senha-vazada.ts';

const sha1 = (s: string) => createHash('sha1').update(s, 'utf8').digest('hex');

test('faixa: 5 primeiros caracteres vão no pedido, o resto fica', () => {
  // SHA-1 de "password" (exemplo público da documentação da API)
  const f = faixaDoSha1(sha1('password'));
  assert.deepEqual(f, { prefixo: '5BAA6', sufixo: '1E4C9B93F3F0682250B6CF8331B7EE68FD8' });
  assert.equal(f.prefixo.length + f.sufixo.length, 40);
});

test('faixa: aceita minúsculas e recusa hash inválido', () => {
  assert.equal(faixaDoSha1('a'.repeat(40)).prefixo, 'AAAAA');
  assert.throws(() => faixaDoSha1('abc'), /SHA1_INVALIDO/);
  assert.throws(() => faixaDoSha1('z'.repeat(40)), /SHA1_INVALIDO/);
});

const resposta = [
  '003D68EB55068C33ACE09247EE4C639306B:3',
  '1E4C9B93F3F0682250B6CF8331B7EE68FD8:9659365',
  '0123456789ABCDEF0123456789ABCDEF012:0',
  '',
].join('\r\n');

test('resposta: acha o sufixo e lê a contagem', () => {
  assert.equal(vezesNaFaixa(resposta, '1E4C9B93F3F0682250B6CF8331B7EE68FD8'), 9659365);
  assert.equal(vezesNaFaixa(resposta, '1e4c9b93f3f0682250b6cf8331b7ee68fd8'), 9659365);
  assert.ok(senhaVazada(resposta, '1E4C9B93F3F0682250B6CF8331B7EE68FD8'));
});

test('resposta: sufixo ausente ou de enchimento (contagem 0) não é vazada', () => {
  assert.equal(senhaVazada(resposta, 'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF'), false);
  assert.equal(senhaVazada(resposta, '0123456789ABCDEF0123456789ABCDEF012'), false);
  assert.equal(senhaVazada('', '1E4C9B93F3F0682250B6CF8331B7EE68FD8'), false);
  assert.equal(senhaVazada('lixo sem formato', '1E4C9B93F3F0682250B6CF8331B7EE68FD8'), false);
});

test('mensagem em português dizendo o que fazer', () => {
  assert.match(MENSAGEM_SENHA_VAZADA, /Escolha outra/);
});
