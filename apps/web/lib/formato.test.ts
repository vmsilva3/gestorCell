import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarPercentual, nomeAparelho } from './formato.ts';

test('percentual com uma casa decimal', () => {
  assert.equal(formatarPercentual(2240), '22,4%');
  assert.equal(formatarPercentual(2000), '20,0%');
  assert.equal(formatarPercentual(5), '0,1%');
  assert.equal(formatarPercentual(0), '0,0%');
  assert.equal(formatarPercentual(-1250), '-12,5%');
  assert.equal(formatarPercentual(10000), '100,0%');
});

test('nome do aparelho com capacidade e cor', () => {
  assert.equal(nomeAparelho({ nome: 'iPhone 13', capacidade_gb: 128, cor: 'Estelar' }), 'iPhone 13 128 GB Estelar');
  assert.equal(nomeAparelho({ nome: 'iPhone 15 Pro', capacidade_gb: 1024, cor: null }), 'iPhone 15 Pro 1 TB');
  assert.equal(nomeAparelho({ nome: 'Outro', capacidade_gb: null, cor: null }), 'Outro');
});
