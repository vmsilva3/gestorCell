import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TODAS_PERMISSOES } from '@gestorcell/core';
import { acessoRelatorios, CATALOGO, catalogoVisivel, TIPOS_RELATORIO } from './catalogo.ts';

test('catálogo: o dono vê todos os cartões, nos quatro grupos do protótipo', () => {
  const g = catalogoVisivel(TODAS_PERMISSOES);
  assert.deepEqual(g.map((x) => x.titulo), ['Vendas', 'Estoque', 'Assistência', 'Financeiro']);
  assert.equal(g.flatMap((x) => x.cartoes).length, CATALOGO.flatMap((x) => x.cartoes).length);
});

test('catálogo: sem financeiro, somem os cartões do Financeiro fora de Relatórios', () => {
  const g = catalogoVisivel(['relatorios.ver', 'venda.criar']);
  const titulos = g.flatMap((x) => x.cartoes.map((c) => c.titulo));
  assert.ok(!titulos.includes('Quanto sobrou no mês'));
  assert.ok(!titulos.includes('Fechamentos de caixa'));
  // crediário em aberto é financeiro (como no painel da loja)
  assert.ok(!titulos.includes('Crediário em aberto'));
  assert.ok(titulos.includes('Estoque e aparelhos parados'));
  assert.deepEqual(catalogoVisivel([]), []);
});

test('catálogo: todo cartão leva a uma tela que existe hoje', () => {
  const telas = ['/relatorios?tipo=vendas', '/relatorios?tipo=comissao', '/relatorios?tipo=estoque', '/relatorios?tipo=os', '/relatorios?tipo=crediario', '/financeiro/resultado', '/caixa'];
  for (const c of CATALOGO.flatMap((x) => x.cartoes)) assert.ok(telas.includes(c.href.split('#')[0]!), c.href);
});

test('catálogo: cada tela aparece em um cartão só', () => {
  const hrefs = CATALOGO.flatMap((x) => x.cartoes.map((c) => c.href));
  assert.equal(new Set(hrefs).size, hrefs.length);
});

test('relatórios: faturamento, lucro e comissão só com as permissões de ver', () => {
  const tudo = acessoRelatorios(TODAS_PERMISSOES);
  assert.deepEqual(tudo.tipos, [...TIPOS_RELATORIO]);
  assert.ok(tudo.faturamento && tudo.lucro && tudo.custo);

  // só "Ver relatórios": estoque e assistência, sem valores de venda
  const so = acessoRelatorios(['relatorios.ver']);
  assert.deepEqual(so.tipos, ['estoque', 'os']);
  assert.ok(!so.faturamento && !so.lucro && !so.custo);
  const titulos = catalogoVisivel(['relatorios.ver']).flatMap((g) => g.cartoes.map((c) => c.titulo));
  assert.ok(!titulos.includes('Vendas por período'));
  assert.ok(!titulos.includes('Comissão dos vendedores'));

  // custo sem faturamento: vê o custo do estoque, mas não o lucro das vendas nem a comissão
  const custo = acessoRelatorios(['relatorios.ver', 'dados.custo_lucro']);
  assert.ok(custo.custo && !custo.lucro);
  assert.deepEqual(custo.tipos, ['estoque', 'os']);

  // faturamento sem custo: vendas sem lucro, sem comissão
  const fat = acessoRelatorios(['relatorios.ver', 'dados.faturamento']);
  assert.ok(fat.faturamento && !fat.lucro);
  assert.deepEqual(fat.tipos, ['vendas', 'estoque', 'os']);
});
