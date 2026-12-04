import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abaixoDaMargemAlvo, conferirMargemAlvo, MARGENS_ALVO_PADRAO, montarMargensAlvo } from './margem-alvo.ts';
import { calcularEntrada } from './entrada.ts';
import { ErroDominio } from './erros.ts';

test('margens da loja: padrão de mercado com o que ela mudou por cima', () => {
  assert.equal(MARGENS_ALVO_PADRAO.seminovo, 2200);
  const m = montarMargensAlvo([{ categoria: 'seminovo', margemBps: 3000 }, { categoria: 'qualquer', margemBps: 1 }]);
  assert.equal(m.seminovo, 3000);
  assert.equal(m.lacrado, 1200);
  assert.equal('qualquer' in m, false);
});

test('margem-alvo vai de 0 a 90%', () => {
  assert.equal(conferirMargemAlvo(9000), 9000);
  assert.equal(conferirMargemAlvo(0), 0);
  for (const v of [9001, -1, 22.5]) assert.throws(() => conferirMargemAlvo(v), (e: unknown) => e instanceof ErroDominio && e.codigo === 'MARGEM_INVALIDA');
});

test('aviso abaixo da margem: só com preço e custo', () => {
  assert.equal(abaixoDaMargemAlvo(100000, 80000, 2200), true); // 20% < 22%
  assert.equal(abaixoDaMargemAlvo(100000, 78000, 2200), false); // 22%
  assert.equal(abaixoDaMargemAlvo(null, 80000, 2200), false);
  assert.equal(abaixoDaMargemAlvo(100000, 0, 2200), false);
});

test('entrada: sem margem digitada, cada linha usa a margem da condição', () => {
  const r = calcularEntrada({
    moeda: 'BRL', custosExtras: 0, margemPorCondicao: { lacrado: 1000, seminovo: 2000, usado: 5000 },
    itens: [
      { modeloId: 'm', serial: 'SERIALA001', condicao: 'lacrado', custo: 90000 },
      { modeloId: 'm', serial: 'SERIALA002', condicao: 'usado', custo: 90000 },
    ],
  });
  assert.deepEqual(r.itens.map((i) => i.precoVenda), [100000, 180000]);
  const igual = calcularEntrada({
    moeda: 'BRL', custosExtras: 0, margemAlvo: 1000, margemPorCondicao: { lacrado: 1000, seminovo: 2000, usado: 5000 },
    itens: [{ modeloId: 'm', serial: 'SERIALA002', condicao: 'usado', custo: 90000 }],
  });
  assert.equal(igual.itens[0]?.precoVenda, 100000);
});
