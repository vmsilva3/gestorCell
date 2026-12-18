/**
 * Chaves de permissão. A tela de Configurações mostra cada uma com o rótulo;
 * o servidor confere a chave antes de cada ação (nunca só na interface).
 */
export const PERMISSOES = {
  'inicio.ver': 'Ver o Início',
  'venda.ver': 'Ver vendas',
  'venda.criar': 'Vender',
  'venda.cancelar': 'Cancelar venda',
  'venda.editar_preco': 'Editar preço na venda',
  'venda.desconto_acima_limite': 'Dar desconto acima do limite',
  'estoque.ver': 'Ver estoque',
  'estoque.entrada': 'Fazer entrada no estoque',
  'estoque.editar': 'Editar itens e ajustar estoque',
  'estoque.baixa': 'Dar baixa no estoque',
  'estoque.estornar_baixa': 'Estornar baixa',
  'estoque.inventario': 'Fazer inventário',
  'os.ver': 'Ver ordens de serviço',
  'os.criar': 'Abrir e editar OS',
  'os.cancelar': 'Cancelar OS',
  'financeiro.ver': 'Ver financeiro',
  'financeiro.editar': 'Lançar e baixar contas',
  'clientes.ver': 'Ver clientes',
  'clientes.editar': 'Cadastrar e editar clientes',
  'relatorios.ver': 'Ver relatórios',
  'dados.custo_lucro': 'Ver custo e lucro',
  'dados.faturamento': 'Ver faturamento da loja',
  'dados.exportar': 'Exportar dados',
  'config.loja': 'Configurar a loja',
  'config.usuarios': 'Gerenciar usuários e perfis',
  'config.assinatura': 'Gerenciar assinatura',
  'dados.excluir_definitivo': 'Excluir registros definitivamente',
} as const;

export type Permissao = keyof typeof PERMISSOES;
export const TODAS_PERMISSOES = Object.keys(PERMISSOES) as Permissao[];

// só o Dono, por padrão (a loja pode dar a outro perfil em Configurações)
const SEM = new Set<Permissao>(['config.assinatura', 'dados.excluir_definitivo', 'dados.exportar', 'os.cancelar', 'estoque.estornar_baixa']);

export const PERFIS_PADRAO: Readonly<Record<'dono' | 'gerente' | 'vendedor' | 'tecnico', { nome: string; permissoes: readonly Permissao[] }>> = {
  dono: { nome: 'Dono', permissoes: TODAS_PERMISSOES },
  gerente: { nome: 'Gerente', permissoes: TODAS_PERMISSOES.filter((p) => !SEM.has(p)) },
  vendedor: {
    nome: 'Vendedor',
    permissoes: ['inicio.ver', 'venda.ver', 'venda.criar', 'estoque.ver', 'os.ver', 'os.criar', 'clientes.ver', 'clientes.editar'],
  },
  tecnico: { nome: 'Técnico', permissoes: ['inicio.ver', 'estoque.ver', 'os.ver', 'os.criar', 'clientes.ver'] },
};

export function ehPermissao(valor: string): valor is Permissao {
  return Object.hasOwn(PERMISSOES, valor);
}

/** Confere uma permissão; chaves desconhecidas vindas do banco são ignoradas. */
export function pode(permissoesDoPerfil: readonly string[], chave: Permissao): boolean {
  return permissoesDoPerfil.includes(chave);
}

/**
 * Quanto o cliente gastou e quanto deve (crediário): só quem vê o financeiro
 * ou o faturamento da loja. Os outros veem o cadastro, as compras e as OS sem valores.
 */
export function podeVerValoresDoCliente(permissoesDoPerfil: readonly string[]): boolean {
  return pode(permissoesDoPerfil, 'financeiro.ver') || pode(permissoesDoPerfil, 'dados.faturamento');
}

export type ChavePerfil = keyof typeof PERFIS_PADRAO;

export interface PerfilParaCadastro {
  chave: ChavePerfil;
  nome: string;
  permissoes: Permissao[];
}

/**
 * Perfis padrão no formato que `criar_empresa` recebe (lista com `chave`).
 * O dono vem primeiro; o banco exige que ele exista.
 */
export function perfisParaCadastro(): PerfilParaCadastro[] {
  return (Object.keys(PERFIS_PADRAO) as ChavePerfil[]).map((chave) => ({
    chave,
    nome: PERFIS_PADRAO[chave].nome,
    permissoes: [...PERFIS_PADRAO[chave].permissoes],
  }));
}
