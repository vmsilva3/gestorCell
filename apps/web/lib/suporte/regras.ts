// "Falar com o suporte" (B3): WhatsApp do suporte vindo da variável de
// ambiente SUPORTE_WHATSAPP (DDD + número, só dígitos). Sem número válido,
// nenhum botão de suporte aparece. Sem import: roda no servidor e no navegador.

/** Número do suporte (DDD + 8 ou 9 dígitos), ou null se a variável faltar ou vier errada. */
export function numeroSuporte(valor: string | undefined | null): string | null {
  const d = (valor ?? '').trim();
  return /^\d{10,11}$/.test(d) ? d : null;
}

export interface QuemPede {
  loja: string;
  usuario?: string | null | undefined;
  /** código do erro (digest) que a tela de erro mostra */
  codigo?: string | null | undefined;
}

/** Nome curto e limpo: sem quebra de linha e sem texto comprido. */
function limpo(texto: string | null | undefined, maximo: number): string {
  return (texto ?? '').replace(/\s+/g, ' ').trim().slice(0, maximo).trim();
}

/**
 * Mensagem já escrita: só loja, usuário e o código do erro. Nada de cliente,
 * valor, IMEI, e-mail ou endereço da tela (pode ter id de registro).
 */
export function mensagemSuporte({ loja, usuario, codigo }: QuemPede): string {
  const nome = limpo(usuario, 60);
  const daLoja = limpo(loja, 80) || 'minha loja';
  const quem = nome ? `Sou ${nome}, da loja ${daLoja}` : `Sou da loja ${daLoja}`;
  const cod = (codigo ?? '').trim();
  const erro = /^[A-Za-z0-9_-]{1,40}$/.test(cod) ? ` Apareceu um erro com o código ${cod}.` : '';
  return `Olá! ${quem}, e preciso de ajuda com o Givtec.${erro}`;
}

/** Link do WhatsApp do suporte com a mensagem pronta, ou null sem número válido. */
export function linkSuporte(numero: string | undefined | null, quem: QuemPede): string | null {
  const n = numeroSuporte(numero);
  if (!n) return null;
  return `https://wa.me/55${n}?text=${encodeURIComponent(mensagemSuporte(quem))}`;
}

/** Texto que já vem escrito na conversa aberta pela página de venda. */
export const MENSAGEM_DUVIDA = 'Oi, quero saber mais sobre o Givtec';

/**
 * Para onde vão os botões de WhatsApp da página de venda (/site/whatsapp).
 * Sem número válido, volta para as dúvidas da página, nunca para um erro.
 */
export function destinoDuvida(numero: string | undefined | null): string {
  const n = numeroSuporte(numero);
  return n ? `https://wa.me/55${n}?text=${encodeURIComponent(MENSAGEM_DUVIDA)}` : '/#duvidas';
}
