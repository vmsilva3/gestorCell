// O que o Google e o WhatsApp leem da página de venda. Dado estruturado só
// pode dizer o que a página mostra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ENDERECO_SITE, PAGINAS_NO_GOOGLE } from './endereco.ts';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const html = readFileSync(`${raiz}public/site/index.html`, 'utf8');
const corpo = html.slice(html.indexOf('<body>'));
const pega = (re: RegExp) => html.match(re)?.[1] ?? '';
const og = (nome: string) => pega(new RegExp(`<meta property="og:${nome}" content="([^"]*)"`));

test('a página de venda aponta para o endereço oficial', () => {
  assert.equal(pega(/<link rel="canonical" href="([^"]*)"/), `${ENDERECO_SITE}/`);
  assert.equal(og('url'), `${ENDERECO_SITE}/`);
  assert.doesNotMatch(html, /vercel\.app|www\.givtec/);
});

test('título e descrição cabem no resultado do Google e são os mesmos ao compartilhar', () => {
  const titulo = pega(/<title>([^<]*)<\/title>/);
  const descricao = pega(/<meta name="description" content="([^"]*)"/);
  assert.ok(titulo.length <= 60, `título com ${titulo.length} letras`);
  assert.ok(descricao.length <= 155, `descrição com ${descricao.length} letras`);
  assert.equal(og('title'), titulo);
  assert.equal(og('description'), descricao);
});

test('imagem de compartilhar existe, tem 1200 x 630 e é leve para o WhatsApp', () => {
  const png = readFileSync(`${raiz}public${new URL(og('image')).pathname}`);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 300_000, `${png.length} bytes`);
});

test('dados estruturados dizem o mesmo preço da página e não inventam avaliação', () => {
  const texto = pega(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const sistema = JSON.parse(texto)['@graph'].find((x: { '@type': string }) => x['@type'] === 'SoftwareApplication');
  assert.ok(corpo.includes(`R$ ${sistema.offers.price.replace('.', ',')}<small>por mês</small>`));
  assert.doesNotMatch(texto, /aggregateRating|ratingValue|"review/i);
});

test('um título principal só, e toda imagem com texto alternativo e arquivo no lugar', () => {
  assert.equal(corpo.match(/<h1[\s>]/g)?.length, 1);
  const imagens = corpo.match(/<img [^>]*>/g) ?? [];
  assert.equal(imagens.length, 6);
  for (const img of imagens) {
    assert.match(img, /alt="[^"]{20,}"/);
    for (const [caminho] of img.matchAll(/\/site\/prints\/[\w-]+\.webp/g)) assert.ok(existsSync(`${raiz}public${caminho}`), caminho);
  }
});

test('WhatsApp: os botões passam pelo servidor e o número não fica na página', () => {
  assert.equal(corpo.match(/href="\/site\/whatsapp"/g)?.length, 2);
  assert.doesNotMatch(html, /wa\.me|api\.whatsapp|tel:/);
  // sem número configurado, /site/whatsapp volta para "/#duvidas"
  assert.match(corpo, /id="duvidas"/);
});

test('cada página do sitemap declara o próprio endereço', () => {
  for (const p of PAGINAS_NO_GOOGLE.filter((x) => x !== '/')) {
    assert.ok(readFileSync(`${raiz}app${p}/page.tsx`, 'utf8').includes(`canonical: enderecoCompleto('${p}')`), p);
  }
});
