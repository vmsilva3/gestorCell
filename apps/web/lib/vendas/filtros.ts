// Filtros da lista de Vendas, lidos do endereço
// (?busca=&periodo=&de=&ate=&vendedor=&situacao=&mostrar=).
// Puros: o que vem do navegador é validado aqui antes de virar consulta.
import { ErroDominio, lerPeriodo, type DataISO } from '@gestorcell/core';
import { escaparLike } from '../estoque/filtros.ts';

/** Atalhos da tela, na ordem do desenho. `todas` não é botão: é o padrão de quem busca. */
export const PERIODOS = { hoje: 'Hoje', '7d': '7 dias', '30d': '30 dias', datas: 'Período' } as const;
export type PeriodoVendas = keyof typeof PERIODOS | 'todas';

export const SITUACOES_VENDA = { todas: 'Situação: todas', concluida: 'Concluídas', cancelada: 'Canceladas' } as const;
export type SituacaoVenda = keyof typeof SITUACOES_VENDA;

export type BuscaVenda =
  | { tipo: 'nenhuma' }
  /** "VD 000123" ou "#123": só o número da venda. */
  | { tipo: 'venda'; numero: number }
  /** Só dígitos: número da venda; com 4 ou mais, também parte do IMEI. */
  | { tipo: 'numero'; numero: number; imeiLike: string | null }
  /** Texto: nome do cliente ou número de série. */
  | { tipo: 'texto'; clienteLike: string; serialLike: string | null };

export interface FiltrosVendas {
  busca: BuscaVenda;
  textoBusca: string;
  periodo: PeriodoVendas;
  /** null só em `todas`. */
  datas: { de: DataISO; ate: DataISO } | null;
  /** O período digitado não serve: a tela mostra a frase e usa o mês. */
  erroPeriodo: string | null;
  vendedor: string | null;
  situacao: SituacaoVenda;
  /** Quantos lotes de POR_LOTE a lista mostra ("Ver mais vendas"). */
  mostrar: number;
}

export const POR_LOTE = 50;
/** Teto do que cabe numa página só; daí em diante, período e filtros. */
export const MAX_LOTES = 100;

export type ParametrosUrl = Record<string, string | string[] | undefined>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function primeiro(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? '';
}

function limparTexto(bruto: string): string {
  // caractere de controle (como %00 no endereço) derruba a consulta no Postgres
  return bruto.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 80);
}

export function lerBuscaVenda(bruto: string): BuscaVenda {
  const texto = limparTexto(bruto);
  if (!texto) return { tipo: 'nenhuma' };
  const venda = /^(?:vd|#)\s*#?\s*(\d{1,15})$/i.exec(texto);
  if (venda) return { tipo: 'venda', numero: Number(venda[1]) };
  const junto = texto.replace(/[\s./-]/g, '');
  if (/^\d{1,15}$/.test(junto)) return { tipo: 'numero', numero: Number(junto), imeiLike: junto.length >= 4 ? `%${junto}%` : null };
  return {
    tipo: 'texto',
    clienteLike: `%${escaparLike(texto)}%`,
    serialLike: junto.length >= 4 ? `%${escaparLike(junto.toUpperCase())}%` : null,
  };
}

/** Data que existe no calendário (2026-02-31 não passa) e que o banco aceita. */
function dataReal(texto: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

function diasAntes(hoje: DataISO, dias: number): DataISO {
  return new Date(Date.parse(`${hoje}T00:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);
}

/** Sem escolha, a tela abre em Hoje; quem busca procura em todas as datas. */
function periodoPadrao(textoBusca: string): PeriodoVendas {
  return textoBusca ? 'todas' : 'hoje';
}

function lerDatas(periodo: PeriodoVendas, p: ParametrosUrl, hoje: DataISO): Pick<FiltrosVendas, 'datas' | 'erroPeriodo'> {
  if (periodo === 'todas') return { datas: null, erroPeriodo: null };
  if (periodo === 'hoje') return { datas: { de: hoje, ate: hoje }, erroPeriodo: null };
  if (periodo === '7d') return { datas: { de: diasAntes(hoje, 6), ate: hoje }, erroPeriodo: null };
  if (periodo === '30d') return { datas: { de: diasAntes(hoje, 29), ate: hoje }, erroPeriodo: null };
  const [de, ate] = [primeiro(p.de), primeiro(p.ate)];
  try {
    if ([de, ate].some((d) => d && !dataReal(d))) throw new ErroDominio('DATA_INVALIDA', 'Confira as datas do período.');
    return { datas: lerPeriodo(de || undefined, ate || undefined, hoje), erroPeriodo: null };
  } catch (e) {
    if (!(e instanceof ErroDominio)) throw e;
    return { datas: lerPeriodo(undefined, undefined, hoje), erroPeriodo: e.message };
  }
}

export function lerFiltrosVendas(p: ParametrosUrl, hoje: DataISO): FiltrosVendas {
  const textoBusca = limparTexto(primeiro(p.busca));
  const pedido = primeiro(p.periodo);
  const periodo = pedido === 'todas' || Object.hasOwn(PERIODOS, pedido) ? (pedido as PeriodoVendas) : periodoPadrao(textoBusca);
  const situacao = primeiro(p.situacao);
  const vendedor = primeiro(p.vendedor);
  const mostrar = /^\d{1,3}$/.test(primeiro(p.mostrar)) ? Number(primeiro(p.mostrar)) : 1;
  return {
    busca: lerBuscaVenda(textoBusca),
    textoBusca,
    periodo,
    ...lerDatas(periodo, p, hoje),
    vendedor: UUID.test(vendedor) ? vendedor.toLowerCase() : null,
    situacao: Object.hasOwn(SITUACOES_VENDA, situacao) ? (situacao as SituacaoVenda) : 'todas',
    mostrar: Math.min(MAX_LOTES, Math.max(1, mostrar)),
  };
}

export interface EnderecoVendas {
  busca?: string;
  periodo?: PeriodoVendas | null;
  de?: string;
  ate?: string;
  vendedor?: string | null;
  situacao?: SituacaoVenda;
  mostrar?: number;
}

/** Endereço da lista com os filtros, mantendo só o que não é padrão. */
export function enderecoVendas(f: EnderecoVendas): string {
  const q = new URLSearchParams();
  const busca = limparTexto(f.busca ?? '');
  if (busca) q.set('busca', busca);
  if (f.periodo && f.periodo !== periodoPadrao(busca)) q.set('periodo', f.periodo);
  if (f.periodo === 'datas') {
    if (f.de) q.set('de', f.de);
    if (f.ate) q.set('ate', f.ate);
  }
  if (f.vendedor) q.set('vendedor', f.vendedor);
  if (f.situacao && f.situacao !== 'todas') q.set('situacao', f.situacao);
  if (f.mostrar && f.mostrar > 1) q.set('mostrar', String(f.mostrar));
  const s = q.toString();
  return s ? `/vendas?${s}` : '/vendas';
}

/**
 * Os filtros da tela, prontos para `enderecoVendas`. O período que é só o
 * padrão não vai junto: quem está em Hoje e busca um IMEI procura em tudo.
 */
export function filtrosNoEndereco(f: FiltrosVendas): EnderecoVendas {
  return {
    busca: f.textoBusca,
    periodo: f.periodo === periodoPadrao(f.textoBusca) ? null : f.periodo,
    ...(f.periodo === 'datas' && f.datas ? f.datas : {}),
    vendedor: f.vendedor,
    situacao: f.situacao,
  };
}

/** Volta da venda para a lista como estava. Passa pela mesma validação: nunca sai de /vendas. */
export function voltarParaLista(lista: string | string[] | undefined, hoje: DataISO): string {
  const f = lerFiltrosVendas(Object.fromEntries(new URLSearchParams(primeiro(lista).slice(0, 500))), hoje);
  return enderecoVendas({ ...filtrosNoEndereco(f), mostrar: f.mostrar });
}

const dataBr = (iso: string) => iso.split('-').reverse().join('/');

export function textoPeriodo(f: Pick<FiltrosVendas, 'periodo' | 'datas'>): string {
  if (f.periodo === 'todas' || !f.datas) return 'em todas as datas';
  if (f.periodo === 'hoje') return 'hoje';
  if (f.periodo === '7d') return 'nos últimos 7 dias';
  if (f.periodo === '30d') return 'nos últimos 30 dias';
  return f.datas.de === f.datas.ate ? `em ${dataBr(f.datas.de)}` : `de ${dataBr(f.datas.de)} a ${dataBr(f.datas.ate)}`;
}

/** "3 vendas hoje · 1 cancelada". A cancelada é contada à parte porque não entra na soma. */
export function textoResumo(r: { concluidas: number; canceladas: number }, f: Pick<FiltrosVendas, 'periodo' | 'datas' | 'situacao'>): string {
  const n = (qtd: number, um: string, varios: string) => `${qtd.toLocaleString('pt-BR')} ${qtd === 1 ? um : varios}`;
  const quando = textoPeriodo(f);
  if (f.situacao === 'cancelada') return `${n(r.canceladas, 'venda cancelada', 'vendas canceladas')} ${quando}`;
  return `${n(r.concluidas, 'venda', 'vendas')} ${quando}${r.canceladas ? ` · ${n(r.canceladas, 'cancelada', 'canceladas')}` : ''}`;
}
