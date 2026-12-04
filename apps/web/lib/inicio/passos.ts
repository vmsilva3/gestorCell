// Lista "Começar a usar" do Início (protótipo: Primeiro acesso): o caminho da
// loja nova até a primeira venda. Some quando todo passo está feito ou
// dispensado ("Trabalho sozinho", "Não uso maquininha"...).
import { pode, type Permissao } from '@gestorcell/core';

export interface SituacaoLoja {
  temCnpj: boolean;
  aparelhos: number;
  usuariosAtivos: number;
  maquininhas: number;
  clientes: number;
  vendas: number;
  /** Passos que a loja marcou como "não uso" (coluna passos_dispensados). */
  dispensados: readonly string[];
  /** Aparelhos, acessórios e clientes de exemplo que a loja ainda tem. */
  exemplos?: number;
}

export type ChavePasso = 'dados_loja' | 'aparelhos' | 'maquininha' | 'clientes' | 'equipe' | 'venda';

/** Passos que nem toda loja usa, com o motivo que aparece no botão. Os mesmos do banco (0041). */
export const DISPENSAVEIS = {
  dados_loja: 'Não tenho CNPJ',
  aparelhos: 'Não vendo aparelhos',
  maquininha: 'Não uso maquininha',
  clientes: 'Não vou importar',
  equipe: 'Trabalho sozinho',
} as const satisfies Partial<Record<ChavePasso, string>>;
export type PassoDispensavel = keyof typeof DISPENSAVEIS;

export function ehDispensavel(chave: unknown): chave is PassoDispensavel {
  return typeof chave === 'string' && Object.hasOwn(DISPENSAVEIS, chave);
}

export interface Passo {
  chave: ChavePasso;
  titulo: string;
  descricao: string;
  feito: boolean;
  /** A loja disse que não usa. Passo feito de verdade vale mais. */
  dispensado: boolean;
  /** Texto do botão de dispensar; null quando o passo é obrigatório. */
  dispensar: string | null;
  /** Tela onde se faz o passo; null enquanto ela não existe. */
  href: string | null;
  /** Permissão para abrir a tela do passo. */
  permissao: Permissao;
}

/** Telas que já existem, por passo. Preencha quando a tela ficar pronta. */
export const TELAS_DOS_PASSOS: Partial<Record<ChavePasso, string>> = {
  aparelhos: '/estoque/entrada?tipo=ajuste', dados_loja: '/configuracoes?aba=loja', maquininha: '/configuracoes/maquininhas', clientes: '/clientes/importar',
  equipe: '/configuracoes/equipe', venda: '/vender',
};

export function passosPrimeiroAcesso(s: SituacaoLoja, telas = TELAS_DOS_PASSOS): Passo[] {
  const passo = (chave: ChavePasso, titulo: string, descricao: string, feito: boolean, permissao: Permissao): Passo => ({
    chave, titulo, descricao, feito, permissao,
    dispensado: !feito && ehDispensavel(chave) && s.dispensados.includes(chave),
    dispensar: ehDispensavel(chave) ? DISPENSAVEIS[chave] : null,
    href: telas[chave] ?? null,
  });
  // ordem e textos do protótipo (tela 10), com "Seus clientes" antes da equipe
  return [
    passo('dados_loja', 'Dados da loja', 'Nome, CNPJ e logo para recibo e termos.', s.temCnpj, 'config.loja'),
    passo('maquininha', 'Formas de pagamento', 'Suas maquininhas e taxas, para o lucro sair certo.', s.maquininhas > 0, 'config.loja'),
    passo('aparelhos', 'Seus aparelhos', 'Importe a planilha do estoque ou faça a primeira entrada.', s.aparelhos > 0, 'estoque.entrada'),
    passo('clientes', 'Seus clientes', 'Traga os clientes do sistema antigo ou da agenda por planilha.', s.clientes > 0, 'clientes.editar'),
    passo('equipe', 'Sua equipe', 'Convide vendedores e técnicos com o perfil certo.', s.usuariosAtivos > 1, 'config.usuarios'),
    passo('venda', 'Primeira venda', (s.exemplos ?? 0) > 0 ? 'Faça uma venda de teste com os dados de exemplo.' : 'Abra o caixa e faça a primeira venda.', s.vendas > 0, 'venda.criar'),
  ];
}

/**
 * Passo pendente (nem feito nem dispensado) com tela pronta e permissão para
 * abrir: ganha o botão "Fazer agora". Vale para todo pendente, não só o
 * próximo: a loja faz os passos fora de ordem (ex.: maquininha e equipe
 * faltando ao mesmo tempo) e cada um precisa do seu botão.
 */
export function fazerAgora(p: Passo, permissoes: readonly string[]): p is Passo & { href: string } {
  return !p.feito && !p.dispensado && p.href !== null && pode(permissoes, p.permissao);
}

export function resumoPassos(passos: readonly Passo[]): { feitos: number; total: number; completo: boolean } {
  const feitos = passos.filter((p) => p.feito || p.dispensado).length;
  return { feitos, total: passos.length, completo: feitos === passos.length };
}

/** Frase do topo do Início enquanto falta passo (protótipo: "Bem-vindo"). */
export function subtituloBoasVindas(faltam: number, temExemplos: boolean): string {
  const passos = faltam === 1 ? 'Falta 1 passo' : `Faltam ${faltam} passos`;
  return `${temExemplos ? 'Sua loja já vem com dados de exemplo para você ver o sistema funcionando. ' : ''}${passos} para começar de verdade.`;
}
