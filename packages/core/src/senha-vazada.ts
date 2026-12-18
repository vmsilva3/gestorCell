/**
 * Senha vazada (decisão do dono do produto em 18/12/2026: plano Free do
 * Supabase, que não tem essa proteção; o nosso servidor faz a conferência).
 *
 * Usa a API Pwned Passwords por faixa (k-anonymity): só os 5 primeiros
 * caracteres do SHA-1 da senha saem do servidor; a resposta traz todos os
 * finais de hash que começam assim e a comparação é feita aqui. A senha e o
 * hash completo nunca são enviados nem registrados.
 *
 * Esta parte é pura: recebe o SHA-1 já calculado (o servidor calcula) e o
 * texto da resposta. O fetch mora em apps/web/lib/auth/senha-vazada.ts.
 */
export const MENSAGEM_SENHA_VAZADA = 'Essa senha já apareceu em vazamentos de outros sites. Escolha outra.';

export interface FaixaSha1 { prefixo: string; sufixo: string }

/** Separa o SHA-1 (40 caracteres hexadecimais) em prefixo de 5 e o resto, em maiúsculas. */
export function faixaDoSha1(sha1Hex: string): FaixaSha1 {
  const h = sha1Hex.trim().toUpperCase();
  if (!/^[0-9A-F]{40}$/.test(h)) throw new Error('SHA1_INVALIDO: o hash precisa ter 40 caracteres hexadecimais.');
  return { prefixo: h.slice(0, 5), sufixo: h.slice(5) };
}

/**
 * Quantas vezes o sufixo aparece na resposta da faixa ("SUFIXO:CONTAGEM" por
 * linha). Linhas de enchimento (Add-Padding) vêm com contagem 0 e não contam.
 */
export function vezesNaFaixa(resposta: string, sufixo: string): number {
  const alvo = sufixo.toUpperCase();
  for (const linha of resposta.split(/\r?\n/)) {
    const [s, c] = linha.trim().split(':');
    if (s?.toUpperCase() === alvo) {
      const n = Number.parseInt(c ?? '', 10);
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
  }
  return 0;
}

/** A senha foi vista em algum vazamento (pelo menos uma vez). */
export function senhaVazada(resposta: string, sufixo: string): boolean {
  return vezesNaFaixa(resposta, sufixo) > 0;
}
