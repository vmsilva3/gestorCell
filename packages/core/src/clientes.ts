import { ErroDominio } from './erros.ts';
import type { DataISO } from './garantia.ts';

/**
 * Clientes: aniversário (com ou sem o ano), lista de pós-venda e as
 * mensagens prontas para abrir no WhatsApp (sem envio automático).
 */
/** Ano guardado quando o cliente não diz o ano do aniversário (bissexto, para aceitar 29/02). */
export const ANO_SEM_ANO = 1904;

/** Lê "DD/MM", "DD/MM/AAAA" ou "AAAA-MM-DD" e devolve a data ISO (sem ano vira 1904). */
export function lerAniversario(texto: string, hoje: DataISO): DataISO | null {
  const t = texto.trim();
  if (!t) return null;
  let d: number; let m: number; let a: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const br = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(t);
  if (iso) { a = Number(iso[1]); m = Number(iso[2]); d = Number(iso[3]); }
  else if (br) { d = Number(br[1]); m = Number(br[2]); a = br[3] ? Number(br[3]) : ANO_SEM_ANO; }
  else throw new ErroDominio('ANIVERSARIO_INVALIDO', 'Aniversário no formato dia/mês ou dia/mês/ano (ex.: 15/03 ou 15/03/1990).');
  const data = new Date(Date.UTC(a, m - 1, d));
  if (data.getUTCMonth() !== m - 1 || data.getUTCDate() !== d) throw new ErroDominio('ANIVERSARIO_INVALIDO', 'Essa data de aniversário não existe.');
  const iso8601 = data.toISOString().slice(0, 10);
  if (a !== ANO_SEM_ANO && (a < 1900 || iso8601 > hoje)) throw new ErroDominio('ANIVERSARIO_INVALIDO', 'Confira o ano do aniversário.');
  return iso8601;
}

export function formatarAniversario(iso: DataISO): string {
  const [a, m, d] = iso.split('-');
  return Number(a) === ANO_SEM_ANO ? `${d}/${m}` : `${d}/${m}/${a}`;
}

/** Quantos dias faltam para o próximo aniversário (0 = hoje). 29/02 conta em 28/02 nos anos comuns. */
export function diasAteAniversario(iso: DataISO, hoje: DataISO): number {
  const [, m, d] = iso.split('-').map(Number) as [number, number, number];
  const [ah] = hoje.split('-').map(Number) as [number];
  const base = Date.parse(`${hoje}T00:00:00Z`);
  const noAno = (ano: number) => {
    const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
    return Date.UTC(ano, m - 1, Math.min(d, ultimo));
  };
  let alvo = noAno(ah);
  if (alvo < base) alvo = noAno(ah + 1);
  return Math.round((alvo - base) / 86_400_000);
}

export type PeriodoAniversario = 'dia' | 'semana' | 'mes';

export function aniversarioNoPeriodo(iso: DataISO, hoje: DataISO, periodo: PeriodoAniversario): boolean {
  if (periodo === 'mes') return iso.slice(5, 7) === hoje.slice(5, 7);
  const dias = diasAteAniversario(iso, hoje);
  return periodo === 'dia' ? dias === 0 : dias <= 6;
}

export function idade(iso: DataISO, hoje: DataISO): number | null {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number];
  if (a === ANO_SEM_ANO) return null;
  const [ah, mh, dh] = hoje.split('-').map(Number) as [number, number, number];
  return ah - a - (mh < m || (mh === m && dh < d) ? 1 : 0);
}

/** Marcos do pós-venda: quem comprou há 7, 15, 30 e 90 dias. */
export const MARCOS_POS_VENDA = [7, 15, 30, 90] as const;
export type MarcoPosVenda = (typeof MARCOS_POS_VENDA)[number];

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? '';

export function mensagemPosVenda(d: { cliente: string; loja: string; dias: MarcoPosVenda; produto: string | null }): string {
  const oi = `Olá, ${primeiroNome(d.cliente)}! Aqui é da ${d.loja}.`;
  const coisa = d.produto ? `o ${d.produto}` : 'a sua compra';
  switch (d.dias) {
    case 7: return `${oi} Passando para saber se está tudo certo com ${coisa}. Qualquer dúvida, é só chamar.`;
    case 15: return `${oi} Como está ${coisa}? Se precisar de película, capinha ou carregador, temos aqui.`;
    case 30: return `${oi} Já faz um mês da sua compra. Se gostou do atendimento, indique a gente para quem precisa de celular.`;
    case 90: return `${oi} Lembrando que fazemos revisão e limpeza do aparelho. Se precisar, é só passar na loja.`;
  }
}

export function mensagemAniversario(d: { cliente: string; loja: string }): string {
  return `Olá, ${primeiroNome(d.cliente)}! A equipe da ${d.loja} deseja um feliz aniversário. Passe na loja: temos um presente para você.`;
}
