// "Falar com o suporte" do Início: WhatsApp do suporte vindo da variável
// SUPORTE_WHATSAPP (DDD + número). Sem número válido, o botão não aparece.
import { linkWhatsapp } from '../recibo/regras.ts';

export function linkSuporte(numero: string | undefined, loja: string): string | null {
  const d = (numero ?? '').trim();
  if (!/^\d{10,11}$/.test(d)) return null;
  return linkWhatsapp(d, `Olá! Sou da loja ${loja} e preciso de ajuda com o GestorCell.`);
}
