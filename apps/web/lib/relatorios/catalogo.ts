// Catálogo de Relatórios (protótipo, tela 21): cartões em grupos, cada um
// abrindo um relatório que já existe. Cartão sem relatório pronto não entra.
import { pode, type Permissao } from '@gestorcell/core';

export interface CartaoRelatorio { titulo: string; descricao: string; href: string; permissoes: readonly Permissao[] }
export interface GrupoRelatorios { titulo: string; cartoes: CartaoRelatorio[] }

const REL: Permissao = 'relatorios.ver';

export const CATALOGO: readonly GrupoRelatorios[] = [
  { titulo: 'Vendas', cartoes: [
    { titulo: 'Vendas por período', descricao: 'Por vendedor, forma de pagamento e venda a venda', href: '/relatorios?tipo=vendas', permissoes: [REL] },
    { titulo: 'Lucro por venda', descricao: 'Com taxa da maquininha e custo real', href: '/relatorios?tipo=vendas#t-lista-vendas', permissoes: [REL, 'dados.custo_lucro'] },
    { titulo: 'Comissão dos vendedores', descricao: 'Por período, pronta para pagar', href: '/relatorios?tipo=comissao', permissoes: [REL] },
  ] },
  { titulo: 'Estoque', cartoes: [
    { titulo: 'Estoque com margem', descricao: 'Custo, preço e margem por aparelho', href: '/relatorios?tipo=estoque', permissoes: [REL] },
    { titulo: 'Aparelhos parados', descricao: 'Há mais de 60 e 90 dias, os mais antigos primeiro', href: '/relatorios?tipo=estoque', permissoes: [REL] },
  ] },
  { titulo: 'Assistência', cartoes: [
    { titulo: 'OS por técnico', descricao: 'Entregues, faturado e lucro', href: '/relatorios?tipo=os', permissoes: [REL] },
  ] },
  { titulo: 'Financeiro', cartoes: [
    { titulo: 'Quanto sobrou no mês', descricao: 'Receitas, custos e despesas', href: '/financeiro/resultado', permissoes: ['financeiro.ver'] },
    { titulo: 'Crediário em aberto', descricao: 'Quem deve, quanto e desde quando', href: '/relatorios?tipo=crediario', permissoes: [REL] },
    { titulo: 'Fechamentos de caixa', descricao: 'Diferenças e motivos', href: '/caixa#t-hist-caixa', permissoes: ['venda.criar', 'financeiro.ver'] },
  ] },
];

/** Grupos com os cartões que a pessoa pode abrir; grupo vazio some. */
export function catalogoVisivel(permissoes: readonly string[]): GrupoRelatorios[] {
  return CATALOGO
    .map((g) => ({ ...g, cartoes: g.cartoes.filter((c) => c.permissoes.every((p) => pode(permissoes, p))) }))
    .filter((g) => g.cartoes.length > 0);
}
