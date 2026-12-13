import type { EmailOtpType } from '@supabase/supabase-js';

/** Tipos de link que o e-mail do Supabase pode trazer e a tela "Aceitar" entende. */
export const TIPOS_DE_LINK: readonly EmailOtpType[] = ['signup', 'invite', 'recovery', 'magiclink', 'email', 'email_change'];

export function tipoDeLink(valor: unknown): EmailOtpType | null {
  return typeof valor === 'string' && (TIPOS_DE_LINK as readonly string[]).includes(valor) ? (valor as EmailOtpType) : null;
}

/** Token do link: só letras, números, hífen e sublinhado (nada que quebre a página). */
export function tokenValido(valor: unknown): valor is string {
  return typeof valor === 'string' && /^[A-Za-z0-9_-]{8,200}$/.test(valor);
}

/** Para onde a pessoa vai depois de aceitar. */
export function destinoDoLink(tipo: EmailOtpType): string {
  return tipo === 'invite' || tipo === 'recovery' ? '/definir-senha' : '/concluir-cadastro';
}

/** Texto da tela "Aceitar" para cada tipo de link. */
export function textoDoLink(tipo: EmailOtpType): { titulo: string; explicacao: string; botao: string } {
  switch (tipo) {
    case 'invite':
      return { titulo: 'Você foi convidado', explicacao: 'Toque em "Aceitar convite" para entrar na loja e criar sua senha.', botao: 'Aceitar convite' };
    case 'recovery':
      return { titulo: 'Criar nova senha', explicacao: 'Toque em "Continuar" para escolher uma nova senha.', botao: 'Continuar' };
    default:
      return { titulo: 'Confirmar seu e-mail', explicacao: 'Toque em "Confirmar e-mail" para terminar o cadastro.', botao: 'Confirmar e-mail' };
  }
}

/**
 * O botão "Aceitar" só vale se o envio saiu do nosso site. O navegador sempre
 * manda Origin num POST; sem ele não há de que desconfiar.
 */
export function envioDoProprioSite(origem: string | null, host: string | null): boolean {
  if (origem === null) return true;
  try { return new URL(origem).host === host; } catch { return false; }
}
