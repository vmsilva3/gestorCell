// Filtros da lista do Estoque, lidos do endereço
// (?situacao=&busca=&condicao=&preco_de=&preco_ate=&bateria=&ordem=&pagina=).
// Puros: o que vem do navegador é validado aqui antes de virar consulta.
import { DIAS_PARADO_INICIO, ErroDominio, formatarReais, lerReais, STATUS_EM_ESTOQUE, type Centavos, type StatusItem } from '@gestorcell/core';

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

export const CONDICOES = { lacrado: 'Lacrado', seminovo: 'Seminovo', usado: 'Usado' } as const;
export type Condicao = keyof typeof CONDICOES;

export const ORDENS = { novo: 'Mais novo', parado: 'Mais parado', menor_preco: 'Menor preço', maior_preco: 'Maior preço' } as const;
export type Ordem = keyof typeof ORDENS;

export type Busca =
  | { tipo: 'nenhuma' }
  /** Só dígitos (4 a 15): parte do IMEI. */
  | { tipo: 'numero'; valor: string }
  /** Texto: modelo, cor, fornecedor ou número de série. */
  | { tipo: 'texto'; valor: string; padraoLike: string; serial: string };

export interface FiltrosEstoque {
  situacao: Situacao;
  busca: Busca;
  textoBusca: string;
  /** Vazia: todas as condições. */
  condicoes: Condicao[];
  precoDe: Centavos | null;
  precoAte: Centavos | null;
  /** Lacrado sem bateria informada passa: é aparelho novo (decisão do dono, 24/12/2026). */
  bateriaMin: number | null;
  ordem: Ordem;
  /** O preço ou a bateria digitados não servem: a tela mostra a frase e não usa esse filtro. */
  erro: string | null;
  pagina: number;
}

export type ParametrosEstoque = Record<string, string | string[] | undefined>;

export const POR_PAGINA = 50;

function primeiro(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? '';
}

/** Escapa % _ e \ para o texto do lojista nunca virar curinga no LIKE. */
export function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// caractere de controle (como %00 no endereço) derruba a consulta no Postgres
const limparTexto = (bruto: string) => bruto.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 80);

export function lerBusca(bruto: string): Busca {
  const texto = limparTexto(bruto);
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

function lerPreco(bruto: string): Centavos | null {
  if (!bruto.trim()) return null;
  const valor = lerReais(bruto);
  if (valor < 0) throw new ErroDominio('VALOR_ILEGIVEL', 'O preço não pode ser negativo.');
  return valor;
}

function lerFaixaDePreco(de: string, ate: string): Pick<FiltrosEstoque, 'precoDe' | 'precoAte' | 'erro'> {
  try {
    const [precoDe, precoAte] = [lerPreco(de), lerPreco(ate)];
    if (precoDe !== null && precoAte !== null && precoDe > precoAte) throw new ErroDominio('FAIXA_INVALIDA', 'O preço "De" está maior que o "Até". Confira os dois.');
    return { precoDe, precoAte, erro: null };
  } catch (e) {
    if (!(e instanceof ErroDominio)) throw e;
    return { precoDe: null, precoAte: null, erro: e.message };
  }
}

function lerBateria(bruto: string): Pick<FiltrosEstoque, 'bateriaMin' | 'erro'> {
  const texto = bruto.replace(/[\s%]/g, '');
  if (!texto) return { bateriaMin: null, erro: null };
  const n = /^\d{1,3}$/.test(texto) ? Number(texto) : 0;
  return n >= 1 && n <= 100 ? { bateriaMin: n, erro: null } : { bateriaMin: null, erro: 'A bateria vai de 1 a 100%.' };
}

/** Quem já saiu do estoque não está parado: a opção nem aparece. */
export function ordensDaSituacao(situacao: Situacao): Ordem[] {
  const saiu = situacao === 'vendido' || situacao === 'baixado';
  return (Object.keys(ORDENS) as Ordem[]).filter((o) => !(saiu && o === 'parado'));
}

export function lerFiltros(p: ParametrosEstoque): FiltrosEstoque {
  const s = primeiro(p.situacao);
  const situacao: Situacao = Object.hasOwn(SITUACOES, s) ? (s as Situacao) : 'estoque';
  const n = Number.parseInt(primeiro(p.pagina), 10);
  const pagina = Number.isSafeInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
  const textoBusca = limparTexto(primeiro(p.busca));
  const pedidas = [p.condicao ?? []].flat();
  const preco = lerFaixaDePreco(primeiro(p.preco_de), primeiro(p.preco_ate));
  const bateria = lerBateria(primeiro(p.bateria));
  return {
    situacao,
    busca: lerBusca(textoBusca),
    textoBusca,
    condicoes: (Object.keys(CONDICOES) as Condicao[]).filter((c) => pedidas.includes(c)),
    ...preco,
    ...bateria,
    erro: preco.erro ?? bateria.erro,
    ordem: ordensDaSituacao(situacao).find((o) => o === primeiro(p.ordem)) ?? 'novo',
    pagina,
  };
}

/** Parâmetros de um endereço ou de um formulário, com os repetidos (condicao) em lista. */
export function parametrosDe(q: URLSearchParams | FormData): ParametrosEstoque {
  return Object.fromEntries([...new Set(q.keys())].map((k) => [k, q.getAll(k).map(String)]));
}

export type EnderecoEstoque = Partial<Omit<FiltrosEstoque, 'busca' | 'erro'>>;

const reaisNoEndereco = (v: Centavos) => (v % 100 ? (v / 100).toFixed(2).replace('.', ',') : String(v / 100));

/** Endereço da lista com filtros, mantendo só o que não é padrão. */
export function enderecoEstoque(f: EnderecoEstoque): string {
  const q = new URLSearchParams();
  const situacao = f.situacao ?? 'estoque';
  if (situacao !== 'estoque') q.set('situacao', situacao);
  const busca = limparTexto(f.textoBusca ?? '');
  if (busca) q.set('busca', busca);
  for (const c of f.condicoes ?? []) q.append('condicao', c);
  if (f.precoDe != null) q.set('preco_de', reaisNoEndereco(f.precoDe));
  if (f.precoAte != null) q.set('preco_ate', reaisNoEndereco(f.precoAte));
  if (f.bateriaMin != null) q.set('bateria', String(f.bateriaMin));
  if (f.ordem && f.ordem !== 'novo' && ordensDaSituacao(situacao).includes(f.ordem)) q.set('ordem', f.ordem);
  if (f.pagina && f.pagina > 1) q.set('pagina', String(f.pagina));
  const s = q.toString();
  return s ? `/estoque?${s}` : '/estoque';
}

/** "Mudar preços" com os mesmos filtros da lista, sobre todas as páginas. */
export function enderecoMudarPrecos(f: EnderecoEstoque): string {
  return enderecoEstoque({ ...f, pagina: 1 }).replace('/estoque', '/estoque/precos');
}

export const SEM_FILTROS = { condicoes: [], precoDe: null, precoAte: null, bateriaMin: null, pagina: 1 } satisfies EnderecoEstoque;

const reaisCurto = (v: Centavos) => formatarReais(v).replace(/,00$/, '');

/** Os filtros ligados, um por etiqueta, com o endereço da lista sem ele. */
export function etiquetasDosFiltros(f: FiltrosEstoque): { rotulo: string; semEla: string }[] {
  const base = { ...f, pagina: 1 };
  const etiquetas = f.condicoes.map((c) => ({ rotulo: CONDICOES[c] as string, semEla: enderecoEstoque({ ...base, condicoes: f.condicoes.filter((x) => x !== c) }) }));
  if (f.precoDe !== null || f.precoAte !== null) {
    const rotulo = f.precoDe === null ? `Até ${reaisCurto(f.precoAte!)}`
      : f.precoAte === null ? `A partir de ${reaisCurto(f.precoDe)}` : `De ${reaisCurto(f.precoDe)} a ${reaisCurto(f.precoAte)}`;
    etiquetas.push({ rotulo, semEla: enderecoEstoque({ ...base, precoDe: null, precoAte: null }) });
  }
  if (f.bateriaMin !== null) {
    etiquetas.push({ rotulo: f.bateriaMin === 100 ? 'Bateria 100%' : `Bateria ${f.bateriaMin}% ou mais`, semEla: enderecoEstoque({ ...base, bateriaMin: null }) });
  }
  return etiquetas;
}

export interface ContagemEstoque {
  total: number;
  /** Só não entraram porque falta informar o preço ou a bateria. Zero com o filtro desligado. */
  semPreco: number;
  semBateria: number;
}

/** "3 sem bateria informada ficaram de fora." */
export function avisoDeFora(c: ContagemEstoque): string | null {
  const partes = [c.semPreco ? `${c.semPreco.toLocaleString('pt-BR')} sem preço` : '', c.semBateria ? `${c.semBateria.toLocaleString('pt-BR')} sem bateria informada` : ''].filter(Boolean);
  if (!partes.length) return null;
  return `${partes.join(' e ')} ${c.semPreco + c.semBateria === 1 ? 'ficou' : 'ficaram'} de fora.`;
}
