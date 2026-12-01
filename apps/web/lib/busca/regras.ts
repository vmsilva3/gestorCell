// Busca geral (Ctrl K): o que a pessoa digitou ou bipou. Puro.
import { escaparLike } from '../estoque/filtros.ts';

export interface Termo {
  texto: string;
  /** Texto para ilike, com os curingas escapados. */
  padrao: string;
  /** Sem espaço, ponto nem traço, em maiúsculas: IMEI ou número de série. */
  codigo: string;
  /** Número da venda ou da OS ("1262", "#1262", "VD 001262", "OS 490"); null quando não é. */
  numero: number | null;
  /** "VD" ou "venda" só procura venda; "OS" só procura OS. */
  so: 'venda' | 'os' | null;
  /** Pedaço de IMEI, telefone ou documento (4 dígitos ou mais); vazio quando não é. */
  digitos: string;
}

export const MINIMO_BUSCA = 2;

/** null quando há pouco texto para procurar. */
export function lerTermo(bruto: unknown): Termo | null {
  const texto = String(bruto ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (texto.length < MINIMO_BUSCA && !/^\d$/.test(texto)) return null;
  const n = /^(?:(vd|venda|os)\s*)?(?:n[ºo°]\s*)?#?\s*(\d{1,9})$/i.exec(texto);
  const prefixo = n?.[1]?.toLowerCase();
  const soDigitos = /^[\d\s().+-]+$/.test(texto) ? texto.replace(/\D/g, '') : '';
  return {
    texto,
    padrao: `%${escaparLike(texto)}%`,
    codigo: texto.replace(/[\s.-]/g, '').toUpperCase(),
    numero: n ? Number(n[2]) : null,
    so: prefixo === 'os' ? 'os' : prefixo ? 'venda' : null,
    digitos: soDigitos.length >= 4 ? soDigitos : '',
  };
}

export interface ItemBusca { chave: string; href: string; titulo: string; detalhe: string; imei?: string | null; serial?: string | null }
export interface GrupoBusca { titulo: 'Aparelhos' | 'Clientes' | 'Vendas e OS'; itens: ItemBusca[] }
