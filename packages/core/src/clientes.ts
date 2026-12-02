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

/**
 * Até quantos dias de compra o cliente continua na lista do marco se ninguém
 * marcar "Feito": até o próximo marco; o de 90 dias, por mais 30.
 */
export const FIM_DO_MARCO: Readonly<Record<MarcoPosVenda, number>> = { 7: 15, 15: 30, 30: 90, 90: 120 };

/** Em que lista do pós-venda entra uma compra feita há `dias` dias (null = em nenhuma). */
export function marcoDoPosVenda(dias: number): MarcoPosVenda | null {
  for (const m of [...MARCOS_POS_VENDA].reverse()) {
    if (dias >= m) return dias < FIM_DO_MARCO[m] ? m : null;
  }
  return null;
}

/** O que fazer em cada marco (texto da tela). */
export const SUGESTAO_POS_VENDA: Readonly<Record<MarcoPosVenda, string>> = {
  7: 'Perguntar se está tudo certo com o aparelho',
  15: 'Pedir avaliação no Google',
  30: 'Oferecer película e capa',
  90: 'Oferecer troca por um modelo mais novo',
};

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? '';

export function mensagemPosVenda(d: { cliente: string; loja: string; dias: MarcoPosVenda; produto: string | null; avaliacao?: string | null }): string {
  const oi = `Olá, ${primeiroNome(d.cliente)}! Aqui é da ${d.loja}.`;
  const coisa = d.produto ? `o ${d.produto}` : 'a sua compra';
  switch (d.dias) {
    case 7: return `${oi} Passando para saber se está tudo certo com ${coisa}. Qualquer dúvida, é só chamar.`;
    case 15: return d.avaliacao
      ? `${oi} Esperamos que esteja gostando! Se puder, deixe sua avaliação da loja no Google: ${d.avaliacao} Ajuda muito a gente.`
      : `${oi} Esperamos que esteja gostando! Se puder, deixe sua avaliação da loja no Google. Ajuda muito a gente.`;
    case 30: return `${oi} Já faz um mês da sua compra. Que tal proteger ${coisa} com película e capinha? Temos várias aqui na loja.`;
    case 90: return `${oi} Já pensou em trocar por um modelo mais novo? Seu aparelho pode entrar como parte do pagamento. Passe na loja para uma avaliação.`;
  }
}

/** Aniversariantes mostrados: de hoje até daqui a 30 dias. */
export const JANELA_ANIVERSARIANTES = 30;

const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;

/** "Hoje · 21/11", "Amanhã · 22/11", "Quinta · 26/11" na semana; depois só "09/12". */
export function rotuloAniversario(iso: DataISO, hoje: DataISO): string {
  const dias = diasAteAniversario(iso, hoje);
  const alvo = new Date(Date.parse(`${hoje}T00:00:00Z`) + dias * 86_400_000);
  const dm = `${String(alvo.getUTCDate()).padStart(2, '0')}/${String(alvo.getUTCMonth() + 1).padStart(2, '0')}`;
  if (dias === 0) return `Hoje · ${dm}`;
  if (dias === 1) return `Amanhã · ${dm}`;
  if (dias < 7) return `${DIAS_DA_SEMANA[alvo.getUTCDay()]} · ${dm}`;
  return dm;
}

export function mensagemAniversario(d: { cliente: string; loja: string }): string {
  return `Olá, ${primeiroNome(d.cliente)}! A equipe da ${d.loja} deseja um feliz aniversário. Passe na loja: temos um presente para você.`;
}
