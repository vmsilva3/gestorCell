// Itens do menu principal. Cada item só aparece quando a tela existe e o
// perfil tem a permissão de ver. Puro, para testar.
import { pode, type Permissao } from '@gestorcell/core';

export interface ItemMenu {
  rotulo: string;
  href: string;
  permissao: Permissao;
  /** Na barra inferior do celular (até 5 itens, como pede a especificação). */
  celular: boolean;
}

/** Em ordem. Telas novas entram aqui quando ficam prontas. */
export const MENU: readonly ItemMenu[] = [
  { rotulo: 'Início', href: '/', permissao: 'inicio.ver', celular: true },
  { rotulo: 'Vender', href: '/vender', permissao: 'venda.criar', celular: true },
  { rotulo: 'Assistência', href: '/assistencia', permissao: 'os.ver', celular: true },
  { rotulo: 'Estoque', href: '/estoque', permissao: 'estoque.ver', celular: true },
  { rotulo: 'Caixa', href: '/caixa', permissao: 'venda.criar', celular: true },
  // fora da barra do celular (cabem 5): fica no topo da tela
  { rotulo: 'Clientes', href: '/clientes', permissao: 'clientes.ver', celular: false },
  { rotulo: 'Financeiro', href: '/financeiro', permissao: 'financeiro.ver', celular: false },
  { rotulo: 'Relatórios', href: '/relatorios', permissao: 'relatorios.ver', celular: false },
  { rotulo: 'Configurações', href: '/configuracoes', permissao: 'config.loja', celular: false },
];

export function itensDoMenu(permissoes: readonly string[]): ItemMenu[] {
  return MENU.filter((i) => pode(permissoes, i.permissao));
}

/** Item ativo: o mais específico cujo endereço é prefixo do caminho atual. */
export function itemAtivo(itens: readonly ItemMenu[], caminho: string): string | null {
  const candidatos = itens.filter((i) => (i.href === '/' ? caminho === '/' : caminho === i.href || caminho.startsWith(`${i.href}/`)));
  candidatos.sort((a, b) => b.href.length - a.href.length);
  return candidatos[0]?.href ?? null;
}
