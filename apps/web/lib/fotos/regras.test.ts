import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caminhoFoto, conferirFoto, enviarOriginal, medidaReduzida, nomeDoArquivo, REDUCAO_FOTO, REDUCAO_LOGO, TAMANHO_MAXIMO, tipoDaImagem } from './regras.ts';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const WEBP = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ');

test('tipo pelo conteúdo: JPEG, PNG e WebP; o resto não', () => {
  assert.equal(tipoDaImagem(JPEG), 'image/jpeg');
  assert.equal(tipoDaImagem(PNG), 'image/png');
  assert.equal(tipoDaImagem(WEBP), 'image/webp');
  assert.equal(tipoDaImagem(new TextEncoder().encode('GIF89a')), null);
  assert.equal(tipoDaImagem(new TextEncoder().encode('<svg onload=alert(1)>')), null);
  assert.equal(tipoDaImagem(new Uint8Array([0xff, 0xd8])), null);
});

test('conferir foto: vazia, grande demais e formato', () => {
  assert.deepEqual(conferirFoto(new Uint8Array()), { problema: 'VAZIA' });
  const grande = new Uint8Array(TAMANHO_MAXIMO + 1); grande.set(JPEG);
  assert.deepEqual(conferirFoto(grande), { problema: 'GRANDE' });
  assert.deepEqual(conferirFoto(new TextEncoder().encode('%PDF-1.7')), { problema: 'FORMATO' });
  assert.deepEqual(conferirFoto(JPEG), { tipo: 'image/jpeg' });
});

test('caminho começa pela empresa e recusa id que não é uuid', () => {
  const e = '11111111-1111-4111-8111-111111111111';
  const i = '22222222-2222-4222-8222-222222222222';
  const f = '33333333-3333-4333-8333-333333333333';
  assert.equal(caminhoFoto(e, i, f, 'image/png'), `${e}/aparelho/${i}/${f}.png`);
  assert.equal(caminhoFoto(e, i, f, 'image/jpeg', 'os'), `${e}/os/${i}/${f}.jpg`);
  assert.throws(() => caminhoFoto(e, '../outra-empresa', f, 'image/jpeg'));
});

test('redução mantém a proporção e não aumenta foto pequena', () => {
  assert.deepEqual(medidaReduzida(4032, 3024), { largura: 1280, altura: 960 });
  assert.deepEqual(medidaReduzida(3024, 4032), { largura: 960, altura: 1280 });
  assert.deepEqual(medidaReduzida(800, 600), { largura: 800, altura: 600 });
  assert.deepEqual(medidaReduzida(3000, 1000, REDUCAO_LOGO.lado), { largura: 800, altura: 267 });
});

test('foto vai em WebP, com JPEG de reserva; logo em WebP ou PNG (transparência)', () => {
  assert.deepEqual(REDUCAO_FOTO.tipos.map(([t]) => t), ['image/webp', 'image/jpeg']);
  assert.deepEqual(REDUCAO_LOGO.tipos.map(([t]) => t), ['image/webp', 'image/png']);
  for (const [, q] of [...REDUCAO_FOTO.tipos, ...REDUCAO_LOGO.tipos]) assert.ok(q > 0 && q <= 1);
});

test('fica com o original só quando o servidor aceita, não diminuiu e já é menor', () => {
  const reduzido = { bytes: 120_000 };
  assert.equal(enviarOriginal({ tipo: 'image/jpeg', bytes: 3_800_000 }, reduzido, true), false);
  assert.equal(enviarOriginal({ tipo: 'image/png', bytes: 2_000 }, reduzido, false), true);
  assert.equal(enviarOriginal({ tipo: 'image/png', bytes: 2_000 }, reduzido, true), false);
  assert.equal(enviarOriginal({ tipo: 'image/heic', bytes: 2_000 }, reduzido, false), false);
  assert.equal(enviarOriginal({ tipo: 'image/heic', bytes: 2_000_000 }, null, true), true);
});

test('nome do arquivo segue o formato gerado', () => {
  assert.equal(nomeDoArquivo('foto', 'image/webp'), 'foto.webp');
  assert.equal(nomeDoArquivo('foto', 'image/jpeg'), 'foto.jpg');
  assert.equal(nomeDoArquivo('logo', 'image/png'), 'logo.png');
  assert.equal(nomeDoArquivo('foto', 'image/heic'), 'foto.jpg');
});
