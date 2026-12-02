import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TODAS_PERMISSOES } from '@gestorcell/core';
import { CATALOGO, catalogoVisivel } from './catalogo.ts';

test('catálogo: o dono vê todos os cartões, nos quatro grupos do protótipo', () => {
  const g = catalogoVisivel(TODAS_PERMISSOES);
  assert.deepEqual(g.map((x) => x.titulo), ['Vendas', 'Estoque', 'Assistência', 'Financeiro']);
  assert.equal(g.flatMap((x) => x.cartoes).length, CATALOGO.flatMap((x) => x.cartoes).length);
});

test('catálogo: sem lucro nem financeiro, somem o lucro por venda e os cartões do Financeiro fora de Relatórios', () => {
  const g = catalogoVisivel(['relatorios.ver', 'venda.criar']);
  const titulos = g.flatMap((x) => x.cartoes.map((c) => c.titulo));
  assert.ok(!titulos.includes('Lucro por venda'));
  assert.ok(!titulos.includes('Quanto sobrou no mês'));
  assert.ok(!titulos.includes('Fechamentos de caixa'));
  assert.ok(titulos.includes('Crediário em aberto'));
  assert.deepEqual(catalogoVisivel([]), []);
});

test('catálogo: todo cartão leva a uma tela que existe hoje', () => {
  const telas = ['/relatorios?tipo=vendas', '/relatorios?tipo=comissao', '/relatorios?tipo=estoque', '/relatorios?tipo=os', '/relatorios?tipo=crediario', '/financeiro/resultado', '/caixa'];
  for (const c of CATALOGO.flatMap((x) => x.cartoes)) assert.ok(telas.includes(c.href.split('#')[0]!), c.href);
});
