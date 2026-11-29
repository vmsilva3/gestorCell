import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc16Pix, lerChavePix, pixCopiaECola, valorDoSinal } from './pix.ts';
import { ErroDominio } from './erros.ts';

test('CRC16 do Pix: valor de referência do padrão (123456789 → 29B1)', () => {
  assert.equal(crc16Pix('123456789'), '29B1');
});

test('Pix copia e cola com chave, valor, nome sem acento e CRC no fim', () => {
  const c = pixCopiaECola({ chave: '+5511987654321', nome: 'Loja São João', cidade: 'São Paulo', valor: 5000, identificador: 'OS-000001' });
  assert.ok(c.startsWith('000201'));
  assert.match(c, /0014br\.gov\.bcb\.pix0114\+5511987654321/);
  assert.match(c, /540550\.00/);
  assert.match(c, /5913LOJA SAO JOAO6009SAO PAULO/);
  assert.match(c, /62120508OS000001/);
  assert.equal(c.slice(-8, -4), '6304');
  assert.equal(c.slice(-4), crc16Pix(c.slice(0, -4)));
  assert.throws(() => pixCopiaECola({ chave: 'x', nome: 'L', cidade: 'C', valor: 0, identificador: '' }), ErroDominio);
});

test('chave Pix: CPF, CNPJ, telefone, e-mail e aleatória', () => {
  assert.equal(lerChavePix('123.456.789-09'), '12345678909');
  assert.equal(lerChavePix('12.345.678/0001-95'), '12345678000195');
  assert.equal(lerChavePix('+55 (11) 98765-4321'), '+5511987654321');
  assert.equal(lerChavePix('Loja@Exemplo.com.br'), 'loja@exemplo.com.br');
  assert.equal(lerChavePix('123E4567-E89B-12D3-A456-426614174000'), '123e4567-e89b-12d3-a456-426614174000');
  assert.throws(() => lerChavePix('qualquer coisa'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PIX_CHAVE_INVALIDA');
});

test('sinal: percentual do orçamento', () => {
  assert.equal(valorDoSinal(29000, 3000), 8700);
  assert.equal(valorDoSinal(29000, 0), 0);
});
