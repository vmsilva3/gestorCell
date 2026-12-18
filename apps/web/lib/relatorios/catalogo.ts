// Catálogo de Relatórios (protótipo, tela 21): cartões em grupos, cada um
// abrindo um relatório que já existe. Cartão sem relatório pronto não entra,
// e dois cartões do protótipo que abririam a mesma tela viram um só.
import { pode, type Permissao } from '@gestorcell/core';

export interface CartaoRelatorio { titulo: string; descricao: string; href: string; permissoes: readonly Permissao[] }
export interface GrupoRelatorios { titulo: string; cartoes: CartaoRelatorio[] }

const REL: Permissao = 'relatorios.ver';
const FAT: Permissao = 'dados.faturamento';
const LUCRO: Permissao = 'dados.custo_lucro';

/** Relatórios da tela /relatorios (e da planilha), na ordem das abas. */
export const TIPOS_RELATORIO = ['vendas', 'estoque', 'os', 'crediario', 'comissao'] as const;
export type TipoRelatorio = (typeof TIPOS_RELATORIO)[number];

/**
 * O que a pessoa vê nos relatórios, além de "Ver relatórios". Faturamento:
 * total vendido. Lucro de venda e OS: faturamento e custo juntos. Comissão: as
 * duas (a comissão e o percentual deixariam deduzir o total ou o lucro).
 * Crediário: o financeiro, como no painel.
 */
export function acessoRelatorios(permissoes: readonly string[]) {
  const faturamento = pode(permissoes, FAT);
  const custo = pode(permissoes, LUCRO);
  return {
    faturamento,
    custo,
    lucro: faturamento && custo,
    tipos: TIPOS_RELATORIO.filter((t) =>
      t === 'vendas' ? faturamento
        : t === 'comissao' ? faturamento && custo
          : t === 'crediario' ? pode(permissoes, 'financeiro.ver')
            : true),
  };
}

export const CATALOGO: readonly GrupoRelatorios[] = [
  { titulo: 'Vendas', cartoes: [
    { titulo: 'Vendas por período', descricao: 'Por vendedor, forma de pagamento e venda a venda, com o lucro', href: '/relatorios?tipo=vendas', permissoes: [REL, FAT] },
    { titulo: 'Comissão dos vendedores', descricao: 'Por período, pronta para pagar', href: '/relatorios?tipo=comissao', permissoes: [REL, FAT, LUCRO] },
  ] },
  { titulo: 'Estoque', cartoes: [
    { titulo: 'Estoque e aparelhos parados', descricao: 'Custo, preço e margem por aparelho, os parados há mais tempo primeiro', href: '/relatorios?tipo=estoque', permissoes: [REL] },
  ] },
  { titulo: 'Assistência', cartoes: [
    { titulo: 'OS por técnico', descricao: 'Entregues, faturado e lucro', href: '/relatorios?tipo=os', permissoes: [REL] },
  ] },
  { titulo: 'Financeiro', cartoes: [
    { titulo: 'Quanto sobrou no mês', descricao: 'Receitas, custos e despesas', href: '/financeiro/resultado', permissoes: ['financeiro.ver'] },
    { titulo: 'Crediário em aberto', descricao: 'Quem deve, quanto e desde quando', href: '/relatorios?tipo=crediario', permissoes: [REL, 'financeiro.ver'] },
    { titulo: 'Fechamentos de caixa', descricao: 'Diferenças e motivos', href: '/caixa#t-hist-caixa', permissoes: ['venda.criar', 'financeiro.ver'] },
  ] },
];

/** Grupos com os cartões que a pessoa pode abrir; grupo vazio some. */
export function catalogoVisivel(permissoes: readonly string[]): GrupoRelatorios[] {
  return CATALOGO
    .map((g) => ({ ...g, cartoes: g.cartoes.filter((c) => c.permissoes.every((p) => pode(permissoes, p))) }))
    .filter((g) => g.cartoes.length > 0);
}
