import { ErroDominio } from './erros.ts';

/** Datas de calendário no formato AAAA-MM-DD, sem fuso: a garantia é por dia. */
export type DataISO = string;

const MS_DIA = 86_400_000;

function paraDia(data: DataISO): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!m) throw new ErroDominio('DATA_INVALIDA', `Data inválida: ${data}.`);
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(a, mes - 1, d);
  const v = new Date(t);
  if (v.getUTCFullYear() !== a || v.getUTCMonth() !== mes - 1 || v.getUTCDate() !== d) {
    throw new ErroDominio('DATA_INVALIDA', `Data inválida: ${data}.`);
  }
  return t / MS_DIA;
}

function deDia(dia: number): DataISO {
  return new Date(dia * MS_DIA).toISOString().slice(0, 10);
}

/** Último dia coberto: começa no dia da venda, então 90 dias termina no dia 89 depois. */
export function fimDaGarantia(inicio: DataISO, dias: number): DataISO {
  if (!Number.isInteger(dias) || dias < 0 || dias > 3650) {
    throw new ErroDominio('GARANTIA_INVALIDA', 'A garantia vai de 0 a 3650 dias.');
  }
  if (dias === 0) return inicio;
  return deDia(paraDia(inicio) + dias - 1);
}

/** Dias que faltam contando hoje; 0 quando já venceu. */
export function diasRestantes(fim: DataISO, hoje: DataISO): number {
  return Math.max(0, paraDia(fim) - paraDia(hoje) + 1);
}

/**
 * Quanto da garantia já passou, para a barra da ficha: dias que faltam e a
 * parte usada em pontos-base (0 = acabou de começar, 10000 = venceu).
 */
export function progressoGarantia(inicio: DataISO, fim: DataISO, hoje: DataISO): { restantes: number; usadoBps: number } {
  const total = paraDia(fim) - paraDia(inicio) + 1;
  const restantes = Math.min(total, diasRestantes(fim, hoje));
  if (total <= 0) return { restantes: 0, usadoBps: 10000 };
  return { restantes, usadoBps: Math.round(((total - restantes) * 10000) / total) };
}

/** Data de hoje no fuso da loja (padrão: São Paulo), sem depender do fuso do servidor. */
export function hojeNoFuso(agora: Date = new Date(), fuso = 'America/Sao_Paulo'): DataISO {
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

/**
 * Termo de garantia que vem pronto. A loja pode trocar o texto em
 * Configurações; a garantia legal (Código de Defesa do Consumidor) vale
 * sempre, com ou sem termo.
 */
export const TERMO_GARANTIA_PADRAO = [
  'A loja garante o funcionamento dos itens deste recibo até a data indicada em cada um, contada a partir do dia da compra.',
  'A garantia cobre defeitos de funcionamento. Não cobre danos por queda, pressão, contato com líquido, uso de carregador inadequado, mau uso, desgaste natural da bateria ou aparelho aberto ou consertado fora da loja.',
  'Para usar a garantia, traga o aparelho e este recibo. A loja avalia o defeito e faz o reparo, a troca ou a devolução do valor, conforme o caso.',
  'Esta garantia da loja não substitui a garantia legal do Código de Defesa do Consumidor.',
].join('\n\n');
