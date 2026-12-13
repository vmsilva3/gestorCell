// Itens do menu principal. Cada item só aparece quando a tela existe e o
// perfil tem a permissão de ver. Puro, para testar.
import { pode, type Permissao } from '@gestorcell/core';
import type { NomeIcone } from '@/components/Icone.tsx';

export interface ItemMenu {
  rotulo: string;
  href: string;
  permissao: Permissao;
  icone: NomeIcone;
  /** Na barra de baixo do celular (as do dia a dia); o resto fica em "Mais". */
  celular: boolean;
}

/** Em ordem (a barra do celular segue o protótipo, tela 9: Início, Vender, Estoque, Assistência). Telas novas entram aqui quando ficam prontas. */
export const MENU: readonly ItemMenu[] = [
  { rotulo: 'Início', href: '/', permissao: 'inicio.ver', icone: 'inicio', celular: true },
  { rotulo: 'Vender', href: '/vender', permissao: 'venda.criar', icone: 'vender', celular: true },
  { rotulo: 'Estoque', href: '/estoque', permissao: 'estoque.ver', icone: 'estoque', celular: true },
  { rotulo: 'Assistência', href: '/assistencia', permissao: 'os.ver', icone: 'assistencia', celular: true },
  { rotulo: 'Caixa', href: '/caixa', permissao: 'venda.criar', icone: 'caixa', celular: false },
  { rotulo: 'Clientes', href: '/clientes', permissao: 'clientes.ver', icone: 'clientes', celular: false },
  { rotulo: 'Financeiro', href: '/financeiro', permissao: 'financeiro.ver', icone: 'financeiro', celular: false },
  { rotulo: 'Relatórios', href: '/relatorios', permissao: 'relatorios.ver', icone: 'relatorios', celular: false },
  { rotulo: 'Configurações', href: '/configuracoes', permissao: 'config.loja', icone: 'configuracoes', celular: false },
];

export function itensDoMenu(permissoes: readonly string[]): ItemMenu[] {
  return MENU.filter((i) => pode(permissoes, i.permissao));
}

/**
 * Menu do computador, na ordem do protótipo. Configurações abre pela marca da
 * loja e o Caixa, pelo aviso embaixo do menu.
 */
const ORDEM_COMPUTADOR = ['/', '/vender', '/estoque', '/assistencia', '/financeiro', '/clientes', '/relatorios'];

export function itensDoComputador(permissoes: readonly string[]): ItemMenu[] {
  const itens = itensDoMenu(permissoes);
  return ORDEM_COMPUTADOR.flatMap((href) => itens.filter((i) => i.href === href));
}

/**
 * Barra de baixo do celular, como nos aplicativos grandes: até 5 lugares.
 * Com até 5 telas, todas ficam na barra; com mais, 4 do dia a dia e "Mais".
 */
export function dividirCelular(itens: readonly ItemMenu[]): { barra: ItemMenu[]; mais: ItemMenu[] } {
  if (itens.length <= 5) return { barra: [...itens], mais: [] };
  const principais = itens.filter((i) => i.celular);
  const outros = itens.filter((i) => !i.celular);
  const barra = [...principais, ...outros].slice(0, 4);
  return { barra, mais: itens.filter((i) => !barra.includes(i)) };
}

/** Item ativo: o mais específico cujo endereço é prefixo do caminho atual. */
export function itemAtivo(itens: readonly ItemMenu[], caminho: string): string | null {
  const candidatos = itens.filter((i) => (i.href === '/' ? caminho === '/' : caminho === i.href || caminho.startsWith(`${i.href}/`)));
  candidatos.sort((a, b) => b.href.length - a.href.length);
  return candidatos[0]?.href ?? null;
}
