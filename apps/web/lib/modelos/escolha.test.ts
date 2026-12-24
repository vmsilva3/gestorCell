import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  agruparModelos, capacidadesDe, comecar, coresDe, escolhaCompleta, escolher, faltaNaEscolha, lerEscolha, sugerirModelos, textoDaEscolha, type ModeloCatalogo,
} from './escolha.ts';

const linha = (nome: string, caps: (number | null)[], cores: (string | null)[]): ModeloCatalogo[] =>
  caps.flatMap((c) => cores.map((k) => ({ id: `${nome}-${c}-${k}`, nome, capacidadeGb: c, cor: k })));
const F = agruparModelos([
  ...linha('iPhone 13', [128, 256, 512], ['Meia-noite', 'Estelar', 'Azul']),
  ...linha('iPhone 13 Pro', [128, 1024], ['Grafite', 'Azul-Sierra']),
  ...linha('AirPods Pro', [null], [null]),
  ...linha('AirPods Pro 3', [null], [null]),
  // da loja: uma capacidade só, e outra com e sem cor
  ...linha('Galaxy S23', [256], ['Preto']),
  ...linha('Moto G84', [256], [null, 'Azul']),
]);
const familia = (nome: string) => F.find((f) => f.nome === nome)!;

test('agrupa por modelo e lista só as opções que existem', () => {
  assert.equal(F.length, 6);
  assert.deepEqual(capacidadesDe(familia('iPhone 13')), [128, 256, 512]);
  assert.deepEqual(coresDe(familia('iPhone 13 Pro'), 1024), ['Grafite', 'Azul-Sierra']);
});

test('três toques montam o mesmo nome do catálogo', () => {
  let e = comecar(familia('iPhone 13'), 'estoque');
  assert.equal(textoDaEscolha(e), 'iPhone 13');
  assert.equal(faltaNaEscolha(e), 'Falta escolher a capacidade e a cor.');
  e = escolher(e, { capacidade: 128 }, 'estoque');
  assert.equal(textoDaEscolha(e), 'iPhone 13 128 GB');
  assert.equal(escolhaCompleta(e), false);
  e = escolher(e, { cor: 'Estelar' }, 'estoque');
  assert.equal(textoDaEscolha(e), 'iPhone 13 128 GB Estelar');
  assert.ok(escolhaCompleta(e));
  assert.equal(textoDaEscolha(escolher(e, { capacidade: 256 }, 'estoque')), 'iPhone 13 256 GB Estelar');
});

test('opção única já vem marcada; sem opções fica pronto no primeiro toque', () => {
  assert.equal(textoDaEscolha(comecar(familia('Galaxy S23'), 'estoque')), 'Galaxy S23 256 GB Preto');
  assert.ok(escolhaCompleta(comecar(familia('AirPods Pro'), 'estoque')));
  const moto = comecar(familia('Moto G84'), 'estoque');
  assert.equal(moto.capacidade, 256);
  assert.equal(escolhaCompleta(moto), false);
  assert.equal(textoDaEscolha(escolher(moto, { cor: null }, 'estoque')), 'Moto G84 256 GB');
});

test('cor que não existe na capacidade nova sai', () => {
  const [f] = agruparModelos([...linha('X', [128], ['Preto', 'Azul']), ...linha('X', [256], ['Preto', 'Verde'])]);
  const e = escolher(escolher(comecar(f!, 'estoque'), { capacidade: 128 }, 'estoque'), { cor: 'Azul' }, 'estoque');
  assert.equal(escolher(e, { capacidade: 256 }, 'estoque').cor, undefined);
});

test('"Não sei" vale na OS e não vale no estoque', () => {
  const os = escolher(escolher(comecar(familia('iPhone 13'), 'os'), { capacidade: null }, 'os'), { cor: 'Azul' }, 'os');
  assert.ok(escolhaCompleta(os));
  assert.equal(textoDaEscolha(os), 'iPhone 13 Azul');
  assert.equal(textoDaEscolha(escolher(os, { cor: null }, 'os')), 'iPhone 13');
  assert.equal(escolher(comecar(familia('iPhone 13'), 'estoque'), { capacidade: null }, 'estoque').capacidade, undefined);
});

test('lê de volta o texto guardado no rascunho, inteiro ou pela metade', () => {
  const ler = (t: string) => { const e = lerEscolha(F, t); return e && [e.familia.nome, e.capacidade, e.cor]; };
  assert.deepEqual(ler('iphone 13 128gb estelar'), ['iPhone 13', 128, 'Estelar']);
  assert.deepEqual(ler('iPhone 13 Pro 1 TB Azul-Sierra'), ['iPhone 13 Pro', 1024, 'Azul-Sierra']);
  assert.deepEqual(ler('iPhone 13 256 GB'), ['iPhone 13', 256, undefined]);
  assert.deepEqual(ler('iPhone 13 Azul'), ['iPhone 13', undefined, 'Azul']);
  assert.deepEqual(ler('iPhone 13'), ['iPhone 13', undefined, undefined]);
  assert.deepEqual(ler('Moto G84 256 GB'), ['Moto G84', 256, null]);
  assert.deepEqual(ler('AirPods Pro'), ['AirPods Pro', null, null]);
  assert.equal(ler('Galaxy A54 128 GB'), null);
  assert.equal(ler('iPhone 13 64 GB'), null);
  assert.equal(ler(''), null);
});

test('sugere modelos; o texto com capacidade ou cor acha direto a opção', () => {
  const rot = (t: string) => sugerirModelos(F, t, 'estoque').itens.map((s) => s.rotulo);
  assert.deepEqual(rot('iphone 13'), ['iPhone 13', 'iPhone 13 Pro']);
  assert.deepEqual(rot('13 128 est'), ['iPhone 13 128 GB Estelar']);
  assert.deepEqual(rot('galaxy a54'), []);
  assert.deepEqual(rot('i'), []);
  const muitas = sugerirModelos(F, '13 azul', 'estoque');
  assert.equal(muitas.itens.length, 5);
  assert.equal(muitas.mais, false);
  assert.equal(sugerirModelos(F, 'iphone gb', 'estoque').mais, true);
});
