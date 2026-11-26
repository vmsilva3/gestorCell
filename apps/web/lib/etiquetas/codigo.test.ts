import { test } from 'node:test';
import assert from 'node:assert/strict';
import { svgCodigoDeBarras } from './codigo.ts';

/**
 * Lê o SVG da bwip-js (traços verticais: centro x e largura) e devolve a
 * sequência de larguras em módulos: barra, espaço, barra, espaço…
 */
function modulos(svg: string): number[] {
  const barras: { ini: number; fim: number }[] = [];
  for (const p of svg.matchAll(/stroke-width="([\d.]+)" d="([^"]+)"/g)) {
    const w = Number(p[1]);
    for (const m of (p[2] ?? '').matchAll(/M([\d.]+) /g)) barras.push({ ini: Number(m[1]) - w / 2, fim: Number(m[1]) + w / 2 });
  }
  barras.sort((a, b) => a.ini - b.ini);
  const menor = Math.min(...barras.map((b) => b.fim - b.ini));
  const seq: number[] = [];
  barras.forEach((b, i) => {
    seq.push(Math.round((b.fim - b.ini) / menor));
    const prox = barras[i + 1];
    if (prox) seq.push(Math.round((prox.ini - b.fim) / menor));
  });
  return seq;
}

test('Code 128 decodificado bate com o padrão oficial ("12" em Code C)', () => {
  // Início C (105) = 211232 · valor 12 = 112232 · verificação (105 + 1×12) mod 103 = 14 = 122231 · parada = 2331112
  const esperado = '211232' + '112232' + '122231' + '2331112';
  assert.equal(modulos(svgCodigoDeBarras('12')).join(''), esperado);
});

test('estrutura válida para IMEI, série e código do produto', () => {
  for (const t of ['356938035643809', 'F2LXK9ABC1', '7891234567895', 'CAP-IP13']) {
    const m = modulos(svgCodigoDeBarras(t));
    // começa com um símbolo de início (A, B ou C) e termina com a parada
    assert.ok(['211412', '211214', '211232'].includes(m.slice(0, 6).join('')), `início de ${t}`);
    assert.equal(m.slice(-7).join(''), '2331112', `parada de ${t}`);
    // cada símbolo tem 11 módulos (a parada, 13)
    const total = m.reduce((s, x) => s + x, 0);
    assert.equal((total - 13) % 11, 0, `total de módulos de ${t}`);
  }
});

test('textos diferentes geram desenhos diferentes; o mesmo texto, o mesmo desenho', () => {
  assert.equal(svgCodigoDeBarras('356938035643809'), svgCodigoDeBarras('356938035643809'));
  assert.notEqual(svgCodigoDeBarras('356938035643809'), svgCodigoDeBarras('356938035643817'));
});

test('recusa texto fora do permitido (nada de HTML no SVG)', () => {
  for (const ruim of ['', '<script>', 'a b', 'abc', 'x'.repeat(33)]) assert.throws(() => svgCodigoDeBarras(ruim));
});
