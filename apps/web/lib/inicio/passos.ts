// Lista "Começar a usar" do Início (protótipo: Primeiro acesso): o caminho da
// loja nova até a primeira venda.

export interface SituacaoLoja {
  temCnpj: boolean;
  aparelhos: number;
  usuariosAtivos: number;
  maquininhas: number;
  clientes: number;
  vendas: number;
}

export interface Passo {
  chave: 'conta' | 'dados_loja' | 'aparelhos' | 'maquininha' | 'clientes' | 'equipe' | 'venda';
  titulo: string;
  descricao: string;
  feito: boolean;
  /** Tela onde se faz o passo; null enquanto ela não existe. */
  href: string | null;
}

/** Telas que já existem, por passo. Preencha quando a tela ficar pronta. */
export const TELAS_DOS_PASSOS: Partial<Record<Passo['chave'], string>> = {
  aparelhos: '/estoque/entrada', dados_loja: '/configuracoes', maquininha: '/configuracoes/maquininhas', clientes: '/clientes/importar',
  equipe: '/configuracoes/equipe', venda: '/vender',
};

export function passosPrimeiroAcesso(s: SituacaoLoja, telas = TELAS_DOS_PASSOS): Passo[] {
  return [
    { chave: 'conta', titulo: 'Conta da loja', descricao: 'Conta criada e você como dono.', feito: true, href: null },
    { chave: 'dados_loja', titulo: 'Dados da loja', descricao: 'Nome e CNPJ para recibos e termos.', feito: s.temCnpj, href: telas.dados_loja ?? null },
    { chave: 'aparelhos', titulo: 'Seus aparelhos', descricao: 'Faça a primeira entrada de aparelhos (dá para trazer de planilha).', feito: s.aparelhos > 0, href: telas.aparelhos ?? null },
    { chave: 'maquininha', titulo: 'Sua maquininha', descricao: 'Taxas do débito e de cada parcela, para cobrar certo no cartão.', feito: s.maquininhas > 0, href: telas.maquininha ?? null },
    { chave: 'clientes', titulo: 'Seus clientes', descricao: 'Traga os clientes do sistema antigo ou da agenda por planilha.', feito: s.clientes > 0, href: telas.clientes ?? null },
    { chave: 'equipe', titulo: 'Sua equipe', descricao: 'Cadastre vendedores e técnicos com o perfil certo.', feito: s.usuariosAtivos > 1, href: telas.equipe ?? null },
    { chave: 'venda', titulo: 'Primeira venda', descricao: 'Abra o caixa e faça a primeira venda no PDV.', feito: s.vendas > 0, href: telas.venda ?? null },
  ];
}

export function resumoPassos(passos: readonly Passo[]): { feitos: number; total: number; completo: boolean } {
  const feitos = passos.filter((p) => p.feito).length;
  return { feitos, total: passos.length, completo: feitos === passos.length };
}
