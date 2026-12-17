// Regras puras do login, sem Next nem Supabase, para testar sem rede.
import { ErroDominio, pode, type Permissao } from '@gestorcell/core';

/** Rotas que abrem sem login. Todo o resto exige sessão. */
export const ROTAS_PUBLICAS = ['/entrar', '/criar-conta', '/auth/confirmar', '/auth/aceitar', '/auth/convite', '/esqueci-senha', '/termos', '/privacidade', '/api/saude', '/api/erro-cliente', '/api/stripe/aviso', '/r', '/acompanhar', '/o', '/site'] as const;

export function ehRotaPublica(caminho: string): boolean {
  return ROTAS_PUBLICAS.some((r) => caminho === r || caminho.startsWith(`${r}/`));
}

/**
 * Para onde voltar depois de entrar. Aceita só caminho interno ("/estoque?x=1"),
 * para o link de login nunca mandar o lojista para outro site.
 */
export function caminhoSeguro(volta: unknown, padrao = '/'): string {
  if (typeof volta !== 'string' || volta.length > 512) return padrao;
  if (!volta.startsWith('/') || volta.startsWith('//') || volta.includes('\\')) return padrao;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(volta)) return padrao;
  try {
    const url = new URL(volta, 'http://interno.invalid');
    if (url.origin !== 'http://interno.invalid') return padrao;
    if (ehRotaPublica(url.pathname)) return padrao;
    return `${url.pathname}${url.search}`;
  } catch {
    return padrao;
  }
}

/** Confere a permissão no servidor; sem ela, a ação para com mensagem clara. */
export function garantirPermissao(permissoes: readonly string[], chave: Permissao): void {
  if (!pode(permissoes, chave)) {
    throw new ErroDominio('SEM_PERMISSAO', 'Seu perfil não pode fazer isto. Peça ao dono da loja para liberar.');
  }
}

/** Erros do Supabase Auth em português, dizendo o que fazer. */
export function mensagemErroLogin(codigo: string | undefined): string {
  switch (codigo) {
    case 'invalid_credentials':
      return 'E-mail ou senha não conferem. Confira e tente de novo.';
    case 'email_not_confirmed':
      return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    case 'user_banned':
      return 'Este acesso está bloqueado. Fale com o dono da loja.';
    default:
      return 'Não foi possível entrar agora. Tente de novo em instantes.';
  }
}
