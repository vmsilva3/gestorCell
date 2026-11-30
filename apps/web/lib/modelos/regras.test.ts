import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerCapacidade, lerDadosModelo } from './regras.ts';

test('capacidade: número, GB e TB', () => {
  assert.equal(lerCapacidade('128'), 128);
  assert.equal(lerCapacidade('256 gb'), 256);
  assert.equal(lerCapacidade('1 TB'), 1024);
  assert.equal(lerCapacidade(''), null);
  assert.throws(() => lerCapacidade('muito'), /GB ou TB/);
});

test('modelo da loja: marca da lista, nome obrigatório, cor e capacidade opcionais', () => {
  const marcas = ['Apple', 'Samsung'];
  assert.deepEqual(lerDadosModelo({ marca: 'Samsung', categoria: 'celular', nome: ' Galaxy  S23 ', capacidade: '256', cor: 'Preto' }, marcas),
    { marca: 'Samsung', categoria: 'celular', nome: 'Galaxy S23', capacidadeGb: 256, cor: 'Preto' });
  assert.equal(lerDadosModelo({ marca: 'Apple', categoria: 'x', nome: 'Vision Pro', capacidade: '', cor: '' }, marcas).categoria, 'celular');
  assert.throws(() => lerDadosModelo({ marca: 'Nenhuma', categoria: 'celular', nome: 'X', capacidade: '', cor: '' }, marcas), /marca/);
  assert.throws(() => lerDadosModelo({ marca: 'Samsung', categoria: 'celular', nome: 'X', capacidade: '', cor: '' }, marcas), /nome do modelo/);
});
