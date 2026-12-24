// Contraste dos pares de cor da marca nos dois temas (WCAG AA: 4,5 para texto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COR_BARRA } from './regras.ts';

const css = readFileSync(fileURLToPath(new URL('../../app/globais.css', import.meta.url)), 'utf8');
function bloco(inicio: string) {
  const i = css.indexOf(inicio);
  assert.ok(i >= 0, inicio);
  return Object.fromEntries([...css.slice(i, css.indexOf('}', i)).matchAll(/--([\w-]+): (#[0-9a-f]{3,6});/g)].map((m) => [m[1], m[2]])) as Record<string, string>;
}
const claro = bloco(':root, .recibo');
const temas = { claro, escuro: { ...claro, ...bloco(":root[data-tema='escuro'] {") } };

function luz(cor: string) {
  const h = cor.length === 4 ? [...cor.slice(1)].map((c) => c + c).join('') : cor.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a: string, b: string) {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const PARES: [texto: string, fundo: string][] = [
  ['grafite', 'vidro'], ['grafite', 'superficie'], ['discreto', 'vidro'], ['discreto', 'superficie'],
  ['texto-2', 'vidro'], ['texto-3', 'vidro'], ['texto-3', 'superficie'], ['texto-3', 'fundo-alto'],
  ['sobre-verde', 'verde'], ['sobre-verde', 'verde-hover'], ['sobre-perigo', 'perigo'], ['sobre-grafite', 'grafite'],
  ['verde-escuro', 'vidro'], ['verde-escuro', 'superficie'], ['verde-escuro', 'verde-suave'], ['verde-texto', 'verde-suave'],
  ['ok-texto', 'ok-suave'], ['ok-texto', 'ok-suave-3'], ['ok-texto-2', 'ok-suave-2'], ['ok-texto-3', 'superficie'],
  ['alerta', 'superficie'], ['alerta', 'vidro'], ['erro-texto-2', 'erro-suave'], ['atencao-texto', 'atencao-suave'],
  ['laranja-texto', 'laranja-suave'], ['azul-texto', 'azul-suave'], ['etiqueta-texto', 'etiqueta'],
  ['sobre-destaque', 'destaque'], ['destaque-sub', 'destaque'], ['destaque-lucro', 'destaque'], ['destaque-alerta', 'destaque'],
];

for (const [tema, cores] of Object.entries(temas)) {
  test(`tema ${tema}: texto e botão com contraste de leitura`, () => {
    const ruins = PARES.map(([t, f]) => ({ par: `${t} em ${f}`, valor: contraste(cores[t] ?? '', cores[f] ?? '') })).filter((p) => !(p.valor >= 4.5));
    assert.deepEqual(ruins, []);
  });
}

for (const [tema, cores] of Object.entries(temas)) {
  test(`tema ${tema}: borda dos campos visível (WCAG 1.4.11: 3 para 1)`, () => {
    const ruins = ['superficie', 'vidro', 'fundo-alto', 'neutro-3']
      .map((fundo) => ({ fundo, valor: contraste(cores['borda-campo'] ?? '', cores[fundo] ?? '') })).filter((p) => !(p.valor >= 3));
    assert.deepEqual(ruins, []);
  });
}

test('campo de digitar ou de escolher não usa a cor das linhas divisórias', () => {
  const ruins = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, seletor, regras]) => seletor!.split(',').some((s) => /(^|[\s>])(input|select|textarea)(?![\w-])[^\s>+~]*$|\.(campo-(qtd|tabela|cliente)|select-coluna|tema-compacto)$/.test(s.trim()))
      && /border(-color)?:[^;]*var\(--(linha|borda|borda-suave|borda-forte|borda-3)\)/.test(regras!))
    .map(([, seletor]) => seletor!.trim());
  assert.deepEqual(ruins, [], 'use var(--borda-campo) na borda do campo');
});

test('a barra do navegador tem a cor de fundo de cada tema', () => {
  assert.equal(COR_BARRA.claro.toLowerCase(), temas.claro.vidro);
  assert.equal(COR_BARRA.escuro.toLowerCase(), temas.escuro.vidro);
});
