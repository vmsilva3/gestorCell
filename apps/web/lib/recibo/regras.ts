// Texto e link do recibo para o WhatsApp. Puro.
import { formatarReais } from '@gestorcell/core';

/** Link do WhatsApp com a mensagem; sem número, abre para a pessoa escolher o contato. */
export function linkWhatsapp(numero: string | null, texto: string): string {
  const d = (numero ?? '').replace(/\D/g, '');
  const para = d.length === 10 || d.length === 11 ? `55${d}` : d;
  return `https://wa.me/${para}?text=${encodeURIComponent(texto)}`;
}

export function mensagemRecibo(r: { loja: string; numero: number; total: number; cliente: string | null }, link: string): string {
  const primeiro = r.cliente?.trim().split(/\s+/)[0];
  return [
    `${primeiro ? `Olá, ${primeiro}! ` : ''}Obrigado pela compra na ${r.loja}.`,
    `Seu recibo e o termo de garantia da venda VD ${String(r.numero).padStart(6, '0')} (${formatarReais(r.total)}):`,
    link,
  ].join('\n');
}
