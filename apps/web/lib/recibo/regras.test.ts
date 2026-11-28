import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkWhatsapp, mensagemRecibo } from './regras.ts';

test('link do WhatsApp com DDI do Brasil e texto codificado', () => {
  assert.equal(linkWhatsapp('11987654321', 'Olá & tchau'), 'https://wa.me/5511987654321?text=Ol%C3%A1%20%26%20tchau');
  assert.equal(linkWhatsapp(null, 'x'), 'https://wa.me/?text=x');
});

test('mensagem do recibo: primeiro nome, número da venda, total e link', () => {
  const m = mensagemRecibo({ loja: 'Loja X', numero: 7, total: 299980, cliente: 'Maria Souza' }, 'https://app/r/tok');
  assert.equal(m, 'Olá, Maria! Obrigado pela compra na Loja X.\nSeu recibo e o termo de garantia da venda VD 000007 (R$ 2.999,80):\nhttps://app/r/tok');
  assert.match(mensagemRecibo({ loja: 'L', numero: 1, total: 100, cliente: null }, 'u'), /^Obrigado pela compra/);
});
