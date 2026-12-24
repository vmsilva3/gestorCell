import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from './erros.ts';
import { calcularPrecoNovo, garantirMudancaPreco, precoMudado, type MudancaPreco } from './mudar-preco.ts';

const cod = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;
const reais = (tipo: 'baixar' | 'aumentar', valor: number): MudancaPreco => ({ tipo, unidade: 'reais', valor });
const pct = (tipo: 'baixar' | 'aumentar', valor: number): MudancaPreco => ({ tipo, unidade: 'percentual', valor });

test('baixar e aumentar em reais mantém os centavos', () => {
  assert.equal(calcularPrecoNovo(259000, reais('baixar', 10000)), 249000);
  assert.equal(calcularPrecoNovo(259990, reais('aumentar', 5050)), 265040);
});

test('porcentagem arredonda para o real inteiro', () => {
  assert.equal(calcularPrecoNovo(259000, pct('baixar', 500)), 246100); // 2.460,50
  assert.equal(calcularPrecoNovo(259990, pct('baixar', 1000)), 234000); // 2.339,91
  assert.equal(calcularPrecoNovo(169900, pct('aumentar', 315)), 175300); // 1.752,52
});

test('preço fixo vale até para quem está sem preço; as outras mudanças o deixam de fora', () => {
  assert.equal(precoMudado(null, { tipo: 'fixo', valor: 199900 }), 199900);
  assert.equal(calcularPrecoNovo(null, reais('baixar', 100)), null);
  assert.equal(calcularPrecoNovo(null, pct('aumentar', 100)), null);
  assert.throws(() => precoMudado(null, reais('aumentar', 100)), cod('SEM_PRECO'));
});

test('não deixa o preço zerado nem negativo', () => {
  assert.throws(() => precoMudado(10000, reais('baixar', 10000)), cod('PRECO_INVALIDO'));
  assert.throws(() => precoMudado(10000, reais('baixar', 20000)), cod('PRECO_INVALIDO'));
  assert.throws(() => precoMudado(1000, pct('baixar', 9999)), cod('PRECO_INVALIDO'));
});

test('mudança vazia, negativa, quebrada ou de 100% é recusada', () => {
  for (const m of [reais('baixar', 0), reais('baixar', -100), pct('baixar', 0), { tipo: 'fixo', valor: 0 } as const]) {
    assert.throws(() => garantirMudancaPreco(m), cod('MUDANCA_VAZIA'));
  }
  assert.throws(() => garantirMudancaPreco(reais('baixar', 10.5)), cod('DINHEIRO_INVALIDO'));
  assert.throws(() => garantirMudancaPreco(pct('baixar', 10000)), cod('TAXA_INVALIDA'));
});
