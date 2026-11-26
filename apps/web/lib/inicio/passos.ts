// Lista "Começar a usar" do Início (protótipo: Primeiro acesso). Só entram
// passos que o sistema já permite fazer; os da etapa de vendas chegam com ela.

export interface SituacaoLoja {
  temCnpj: boolean;
  aparelhos: number;
  usuariosAtivos: number;
}

export interface Passo {
  chave: 'conta' | 'dados_loja' | 'aparelhos' | 'equipe';
  titulo: string;
  descricao: string;
  feito: boolean;
  /** Tela onde se faz o passo; null enquanto ela não existe. */
  href: string | null;
}

/** Telas que já existem, por passo. Preencha quando a tela ficar pronta. */
export const TELAS_DOS_PASSOS: Partial<Record<Passo['chave'], string>> = { aparelhos: '/estoque/entrada', dados_loja: '/configuracoes', equipe: '/configuracoes/equipe' };

export function passosPrimeiroAcesso(s: SituacaoLoja, telas = TELAS_DOS_PASSOS): Passo[] {
  return [
    { chave: 'conta', titulo: 'Conta da loja', descricao: 'Conta criada e você como dono.', feito: true, href: null },
    { chave: 'dados_loja', titulo: 'Dados da loja', descricao: 'Nome e CNPJ para recibos e termos.', feito: s.temCnpj, href: telas.dados_loja ?? null },
    { chave: 'aparelhos', titulo: 'Seus aparelhos', descricao: 'Faça a primeira entrada de aparelhos.', feito: s.aparelhos > 0, href: telas.aparelhos ?? null },
    { chave: 'equipe', titulo: 'Sua equipe', descricao: 'Cadastre vendedores e técnicos com o perfil certo.', feito: s.usuariosAtivos > 1, href: telas.equipe ?? null },
  ];
}

export function resumoPassos(passos: readonly Passo[]): { feitos: number; total: number; completo: boolean } {
  const feitos = passos.filter((p) => p.feito).length;
  return { feitos, total: passos.length, completo: feitos === passos.length };
}
