import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirFechamento, conferirSangria, esperadoDoCaixa, zeradoPorForma } from './caixa.ts';
import { ErroDominio } from './erros.ts';

const MOV = [
  { tipo: 'abertura', forma: 'dinheiro', valor: 20000 },
  { tipo: 'suprimento', forma: 'dinheiro', valor: 5000 },
  { tipo: 'venda', forma: 'dinheiro', valor: 15000 },
  { tipo: 'venda', forma: 'pix', valor: 250000 },
  { tipo: 'venda', forma: 'credito', valor: 399000 },
  { tipo: 'sangria', forma: 'dinheiro', valor: 10000 },
  { tipo: 'estorno', forma: 'pix', valor: 50000 },
] as const;

test('esperado por forma: abertura, suprimento e venda somam; sangria e estorno tiram', () => {
  assert.deepEqual(esperadoDoCaixa(MOV), { dinheiro: 30000, pix: 200000, debito: 0, credito: 399000 });
  assert.deepEqual(esperadoDoCaixa([]), zeradoPorForma());
  assert.throws(() => esperadoDoCaixa([{ tipo: 'venda', forma: 'pix', valor: 0 }]), ErroDominio);
});

test('conferência: sem diferença não pede motivo; faltou ou sobrou pede', () => {
  const esperado = esperadoDoCaixa(MOV);
  const certo = conferirFechamento(esperado, { dinheiro: 30000 });
  assert.equal(certo.total, 0);
  assert.equal(certo.precisaMotivo, false);
  assert.equal(certo.contado.pix, 200000);
  const faltou = conferirFechamento(esperado, { dinheiro: 29500, pix: 200100 });
  assert.deepEqual(faltou.diferenca, { dinheiro: -500, pix: 100, debito: 0, credito: 0 });
  assert.equal(faltou.total, -400);
  assert.equal(faltou.precisaMotivo, true);
  assert.throws(() => conferirFechamento(esperado, { dinheiro: -1 }), ErroDominio);
});

test('sangria não passa do dinheiro do caixa', () => {
  assert.doesNotThrow(() => conferirSangria(30000, 30000));
  assert.throws(() => conferirSangria(30001, 30000), (e: unknown) => e instanceof ErroDominio && e.codigo === 'SANGRIA_MAIOR_QUE_CAIXA');
  assert.throws(() => conferirSangria(0, 30000), ErroDominio);
});

test('compra de aparelho usado sai do caixa (dinheiro ou Pix); a compra desfeita devolve', () => {
  assert.deepEqual(esperadoDoCaixa([...MOV, { tipo: 'compra', forma: 'dinheiro', valor: 10000 }, { tipo: 'compra', forma: 'pix', valor: 100000 }]),
    { dinheiro: 20000, pix: 100000, debito: 0, credito: 399000 });
  assert.deepEqual(esperadoDoCaixa([...MOV, { tipo: 'compra', forma: 'pix', valor: 100000 }, { tipo: 'compra_desfeita', forma: 'pix', valor: 100000 }]),
    esperadoDoCaixa(MOV));
});
