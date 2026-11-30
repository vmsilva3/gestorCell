// Regras da equipe (convidar, mudar perfil, desativar, comissão). Puras.
import { ErroDominio, lerPercentual } from '@gestorcell/core';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface DadosConvite {
  nome: string;
  email: string;
  perfilId: string;
}

export function validarConvite(e: { nome: unknown; email: unknown; perfilId: unknown }): {
  dados: DadosConvite;
  erros: Partial<Record<keyof DadosConvite, string>>;
} {
  const nome = typeof e.nome === 'string' ? e.nome.replace(/\s+/g, ' ').trim() : '';
  const email = typeof e.email === 'string' ? e.email.trim().toLowerCase() : '';
  const perfilId = typeof e.perfilId === 'string' ? e.perfilId : '';
  const erros: Partial<Record<keyof DadosConvite, string>> = {};
  if (!nome) erros.nome = 'Informe o nome da pessoa.';
  else if (nome.length > 120) erros.nome = 'Use no máximo 120 caracteres.';
  if (!EMAIL.test(email) || email.length > 254) erros.email = 'Confira o e-mail: precisa ser como nome@exemplo.com.br.';
  if (!UUID.test(perfilId)) erros.perfilId = 'Escolha o perfil.';
  return { dados: { nome, email, perfilId }, erros };
}

/** Ninguém dá um perfil com permissão que não tem (sem escalar privilégio). */
export function podeAtribuirPerfil(minhas: readonly string[], doPerfil: readonly string[]): boolean {
  return doPerfil.every((p) => minhas.includes(p));
}

export interface Eu { usuarioId: string; permissoes: readonly string[] }
export interface Alvo { usuarioId: string; permissoesDoPerfil: readonly string[] }

/** Motivo para não poder alterar o acesso de alguém, ou null se pode. */
export function motivoParaNaoGerenciar(eu: Eu, alvo: Alvo): string | null {
  if (eu.usuarioId === alvo.usuarioId) return 'Você não pode alterar o próprio acesso. Peça a outra pessoa com permissão.';
  if (!podeAtribuirPerfil(eu.permissoes, alvo.permissoesDoPerfil)) {
    return 'Esta pessoa tem permissões que você não tem; só quem tem todas elas pode alterar o acesso dela.';
  }
  return null;
}

export type SituacaoMembro = 'ativo' | 'convite_pendente' | 'desativado';

export function situacaoMembro(ativo: boolean, auth: { confirmadoEm: string | null } | undefined): SituacaoMembro {
  if (!ativo) return 'desativado';
  return auth && auth.confirmadoEm ? 'ativo' : 'convite_pendente';
}

export const ROTULO_SITUACAO: Record<SituacaoMembro, string> = {
  ativo: 'Ativo',
  convite_pendente: 'Convite enviado',
  desativado: 'Desativado',
};

/** Erros do convite no Supabase Auth em português. */
export function mensagemErroConvite(codigo: string | undefined): string {
  switch (codigo) {
    case 'email_exists':
    case 'user_already_exists':
      return 'Este e-mail já tem conta no GestorCell. Por enquanto, cada login pertence a uma loja só: use outro e-mail.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Muitos e-mails enviados agora. Espere alguns minutos e tente de novo.';
    case 'email_address_invalid':
      return 'Este e-mail não pode receber convite. Confira ou use outro.';
    default:
      return 'Não foi possível enviar o convite agora. Tente de novo em instantes.';
  }
}

/** Percentuais de comissão digitados ("5", "2,5"); vazio vale 0%. */
export function lerComissoes(venda: unknown, servico: unknown): { vendaBps: number; servicoBps: number } | { erro: string } {
  const ler = (v: unknown, campo: string) => {
    const t = typeof v === 'string' ? v.trim() : '';
    return t ? lerPercentual(t, campo) : 0;
  };
  try {
    return { vendaBps: ler(venda, 'comissão sobre vendas'), servicoBps: ler(servico, 'comissão sobre serviços') };
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
}
