// Filtros da lista do Estoque, lidos do endereço (?situacao=&busca=&pagina=).
// Puros: o que vem do navegador é validado aqui antes de virar consulta.
import { DIAS_PARADO_INICIO, STATUS_EM_ESTOQUE, type StatusItem } from '@gestorcell/core';

export const SITUACOES = {
  estoque: { rotulo: 'Em estoque', status: STATUS_EM_ESTOQUE },
  disponivel: { rotulo: 'Disponíveis', status: ['disponivel'] },
  em_revisao: { rotulo: 'Em revisão', status: ['em_revisao'] },
  reservado: { rotulo: 'Reservados', status: ['reservado'] },
  em_conserto: { rotulo: 'Em conserto', status: ['em_conserto'] },
  /** Disponíveis há mais de 30 dias (pendência do Início). */
  parados: { rotulo: `Parados há mais de ${DIAS_PARADO_INICIO} dias`, status: ['disponivel'] },
  vendido: { rotulo: 'Vendidos', status: ['vendido'] },
  baixado: { rotulo: 'Baixados', status: ['baixado'] },
} as const satisfies Record<string, { rotulo: string; status: readonly StatusItem[] }>;

export type Situacao = keyof typeof SITUACOES;

export type Busca =
  | { tipo: 'nenhuma' }
  /** Só dígitos (4 a 15): parte do IMEI. */
  | { tipo: 'numero'; valor: string }
  /** Texto: modelo, cor, fornecedor ou número de série. */
  | { tipo: 'texto'; valor: string; padraoLike: string; serial: string };

export interface FiltrosEstoque {
  situacao: Situacao;
  busca: Busca;
  pagina: number;
}

export const POR_PAGINA = 50;

function primeiro(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? '';
}

/** Escapa % _ e \ para o texto do lojista nunca virar curinga no LIKE. */
export function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function lerBusca(bruto: string): Busca {
  const texto = bruto.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!texto) return { tipo: 'nenhuma' };
  const semEspaco = texto.replace(/[\s.-]/g, '');
  if (/^\d{4,15}$/.test(semEspaco)) return { tipo: 'numero', valor: semEspaco };
  return {
    tipo: 'texto',
    valor: texto,
    padraoLike: `%${escaparLike(texto)}%`,
    serial: `%${escaparLike(semEspaco.toUpperCase())}%`,
  };
}

export function lerFiltros(p: Record<string, string | string[] | undefined>): FiltrosEstoque {
  const s = primeiro(p.situacao);
  const situacao: Situacao = Object.hasOwn(SITUACOES, s) ? (s as Situacao) : 'estoque';
  const n = Number.parseInt(primeiro(p.pagina), 10);
  const pagina = Number.isSafeInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
  return { situacao, busca: lerBusca(primeiro(p.busca)), pagina };
}

/** Endereço da lista com filtros, mantendo só o que não é padrão. */
export function enderecoEstoque(f: { situacao: Situacao; busca?: string; pagina?: number }): string {
  const q = new URLSearchParams();
  if (f.situacao !== 'estoque') q.set('situacao', f.situacao);
  if (f.busca?.trim()) q.set('busca', f.busca.trim());
  if (f.pagina && f.pagina > 1) q.set('pagina', String(f.pagina));
  const s = q.toString();
  return s ? `/estoque?${s}` : '/estoque';
}
