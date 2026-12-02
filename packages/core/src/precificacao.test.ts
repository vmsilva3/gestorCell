import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lucroDoItem, margemBps, markupBps, precoSugerido } from './precificacao.ts';
import { ErroDominio } from './erros.ts';

test('margem sobre o preço de venda', () => {
  assert.equal(margemBps(100000, 80000), 2000);
  assert.equal(margemBps(0, 500), 0);
  assert.equal(margemBps(100000, 120000), -2000);
});

test('preço sugerido nunca fica abaixo da margem-alvo', () => {
  for (const custo of [0, 1, 99999, 185000, 318000, 339500]) {
    for (const m of [0, 1200, 2200, 2500, 8000]) {
      for (const arred of [1, 100, 1000]) {
        const p = precoSugerido(custo, m, arred);
        assert.equal(p % arred, 0);
        if (p > 0) assert.ok(margemBps(p, custo) >= m - 1, `${custo}/${m}/${arred} → ${p}`);
        assert.ok(p >= custo);
      }
    }
  }
  assert.equal(precoSugerido(185000, 2200), 238000);
});

test('preço sugerido valida entradas', () => {
  assert.throws(() => precoSugerido(-1, 2000), ErroDominio);
  assert.throws(() => precoSugerido(100, 10000), ErroDominio);
  assert.throws(() => precoSugerido(100, 2000, 0), ErroDominio);
});

test('lucro do item desconta custo e taxa', () => {
  const r = lucroDoItem(464900, 339500, 37192);
  assert.equal(r.lucro, 88208);
  assert.equal(r.margem, margemBps(464900, 339500 + 37192));
});

test('markup é o lucro sobre o custo; sem custo, não há markup', () => {
  assert.equal(markupBps(589000, 460000), 2804);
  assert.equal(markupBps(100000, 80000), 2500);
  assert.equal(markupBps(70000, 80000), -1250);
  assert.equal(markupBps(100000, 0), null);
});
