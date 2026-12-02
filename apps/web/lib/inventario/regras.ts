// Regras do inventário. Puras: o banco só guarda as leituras.

/**
 * O que foi bipado ou digitado. Só dígitos (com espaços, pontos ou hífens,
 * como na etiqueta) até 15: IMEI. Senão: número de série ou código de barras
 * do produto (letras maiúsculas, números, ponto e hífen).
 */
export function normalizarLeitura(texto: unknown): { codigo: string; soDigitos: boolean } | null {
  if (typeof texto !== 'string') return null;
  const compacto = texto.replace(/\s/g, '').toUpperCase();
  if (!compacto || compacto.length > 40) return null;
  const digitos = compacto.replace(/[.-]/g, '');
  if (/^\d{1,15}$/.test(digitos) && digitos.length === 15) return { codigo: digitos, soDigitos: true };
  if (!/^[0-9A-Z.-]{1,40}$/.test(compacto)) return null;
  return { codigo: compacto, soDigitos: false };
}

export type ResultadoLeitura =
  | { tipo: 'aparelho'; situacao: 'conferido' | 'repetido' | 'fora_do_estoque'; nome: string; status: string }
  | { tipo: 'produto'; nome: string; contado: number }
  | { tipo: 'nao_encontrado'; codigo: string };

export function mensagemLeitura(r: ResultadoLeitura): { texto: string; ok: boolean } {
  if (r.tipo === 'produto') return { texto: `${r.nome}: ${r.contado} contado${r.contado === 1 ? '' : 's'} até agora.`, ok: true };
  if (r.tipo === 'nao_encontrado') return { texto: `Código ${r.codigo} não encontrado no sistema.`, ok: false };
  if (r.situacao === 'conferido') return { texto: `Encontrado: ${r.nome}`, ok: true };
  if (r.situacao === 'repetido') return { texto: `${r.nome}: já tinha sido bipado.`, ok: false };
  return { texto: `${r.nome} está como "${r.status}" e não deveria estar na loja.`, ok: false };
}

type AparelhoResumo = { id: string; nome: string; codigo: string | null; status?: string };

export interface ResumoInventario {
  /** Aparelhos que deveriam estar na loja (em estoque, menos os em conserto não bipados). */
  aparelhosEsperados: number;
  aparelhosConferidos: number;
  aparelhosFaltando: AparelhoResumo[];
  aparelhosForaDoEstoque: { id: string; nome: string; status: string }[];
  naoEncontrados: string[];
  produtos: { id: string; nome: string; saldo: number; contado: number; diferenca: number }[];
  produtosNaoContados: { id: string; nome: string; saldo: number }[];
  /** Bipados e em estoque. Resumos guardados antes de dez/2026 não têm. */
  aparelhosEncontrados?: AparelhoResumo[];
  /** Em conserto e não bipados: estão fora da loja, não faltam. Resumos antigos não têm. */
  aparelhosForaDaLoja?: AparelhoResumo[];
}

/** Junta o que o sistema espera com o que foi bipado. */
export function calcularResumo(entrada: {
  emEstoque: { id: string; nome: string; codigo: string | null; status?: string; foraDaLoja?: boolean }[];
  lidosAparelhos: { id: string; nome: string; status: string; emEstoque: boolean }[];
  naoEncontrados: string[];
  produtosContados: { id: string; nome: string; saldo: number; contado: number }[];
  produtosComSaldo: { id: string; nome: string; saldo: number }[];
}): ResumoInventario {
  const lidos = new Set(entrada.lidosAparelhos.map((a) => a.id));
  const contados = new Set(entrada.produtosContados.map((p) => p.id));
  const so = ({ id, nome, codigo, status }: AparelhoResumo): AparelhoResumo => (status === undefined ? { id, nome, codigo } : { id, nome, codigo, status });
  const encontrados = entrada.emEstoque.filter((a) => lidos.has(a.id)).map(so);
  const foraDaLoja = entrada.emEstoque.filter((a) => !lidos.has(a.id) && a.foraDaLoja).map(so);
  const faltando = entrada.emEstoque.filter((a) => !lidos.has(a.id) && !a.foraDaLoja).map(so);
  return {
    aparelhosEsperados: encontrados.length + faltando.length,
    aparelhosConferidos: encontrados.length,
    aparelhosFaltando: faltando,
    aparelhosForaDoEstoque: entrada.lidosAparelhos.filter((a) => !a.emEstoque).map(({ id, nome, status }) => ({ id, nome, status })),
    naoEncontrados: [...new Set(entrada.naoEncontrados)],
    produtos: entrada.produtosContados.map((p) => ({ ...p, diferenca: p.contado - p.saldo })),
    produtosNaoContados: entrada.produtosComSaldo.filter((p) => !contados.has(p.id) && p.saldo > 0),
    aparelhosEncontrados: encontrados,
    aparelhosForaDaLoja: foraDaLoja,
  };
}

export type SituacaoContagem = 'faltando' | 'divergente' | 'fora_do_sistema' | 'fora_da_loja' | 'encontrado';

export interface LinhaContagem {
  chave: string;
  /** Ficha do aparelho, quando ele existe no sistema. */
  id: string | null;
  nome: string;
  codigo: string | null;
  /** Situação no sistema (Disponível, Vendido...). */
  noSistema: string | null;
  situacao: SituacaoContagem;
  /** Texto do selo "Na contagem". */
  rotulo: string;
}

/** Linhas da tabela "Contagem de hoje": primeiro o que precisa de atenção, depois o que está fora da loja e o que foi encontrado. */
export function linhasContagem(r: ResumoInventario): LinhaContagem[] {
  return [
    ...r.aparelhosFaltando.map((a): LinhaContagem => ({ chave: a.id, id: a.id, nome: a.nome, codigo: a.codigo, noSistema: a.status ?? null, situacao: 'faltando', rotulo: 'Não encontrado' })),
    ...r.aparelhosForaDoEstoque.map((a): LinhaContagem => ({ chave: a.id, id: a.id, nome: a.nome, codigo: null, noSistema: a.status, situacao: 'divergente', rotulo: `Bipado, mas consta ${a.status.toLowerCase()}` })),
    ...r.naoEncontrados.map((c): LinhaContagem => ({ chave: `codigo-${c}`, id: null, nome: 'Código fora do sistema', codigo: c, noSistema: null, situacao: 'fora_do_sistema', rotulo: 'Não cadastrado' })),
    ...(r.aparelhosForaDaLoja ?? []).map((a): LinhaContagem => ({ chave: a.id, id: a.id, nome: a.nome, codigo: a.codigo, noSistema: a.status ?? null, situacao: 'fora_da_loja', rotulo: 'Fora da loja: em conserto' })),
    ...(r.aparelhosEncontrados ?? []).map((a): LinhaContagem => ({ chave: a.id, id: a.id, nome: a.nome, codigo: a.codigo, noSistema: a.status ?? null, situacao: 'encontrado', rotulo: 'Encontrado' })),
  ];
}

/** Precisa de atenção: faltando, bipado fora do estoque e código que o sistema não conhece. */
export function precisaAtencao(linha: LinhaContagem): boolean {
  return linha.situacao === 'faltando' || linha.situacao === 'divergente' || linha.situacao === 'fora_do_sistema';
}

/** Total de divergências: bipados fora do estoque e códigos fora do sistema. */
export function totalDivergencias(r: ResumoInventario): number {
  return r.aparelhosForaDoEstoque.length + r.naoEncontrados.length;
}

/** Legenda do cartão "Divergências": "1 consta vendido · 2 fora do sistema". */
export function legendaDivergencias(r: ResumoInventario): string {
  if (totalDivergencias(r) === 0) return 'nada fora do lugar';
  const porStatus = new Map<string, number>();
  for (const a of r.aparelhosForaDoEstoque) porStatus.set(a.status.toLowerCase(), (porStatus.get(a.status.toLowerCase()) ?? 0) + 1);
  const partes = [...porStatus].map(([s, n]) => `${n} consta${n === 1 ? '' : 'm'} ${s}`);
  if (r.naoEncontrados.length > 0) partes.push(`${r.naoEncontrados.length} fora do sistema`);
  return partes.join(' · ');
}

/** "há 4 min" desde a última leitura. */
export function tempoDesde(quando: Date | null, agora: Date): string {
  if (!quando) return 'nenhuma leitura ainda';
  const min = Math.floor((agora.getTime() - quando.getTime()) / 60_000);
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return `há ${d} dia${d === 1 ? '' : 's'}`;
}

/** Porcentagem da barra de progresso (0 a 100, inteira). */
export function progressoContagem(r: Pick<ResumoInventario, 'aparelhosConferidos' | 'aparelhosEsperados'>): number {
  if (r.aparelhosEsperados <= 0) return r.aparelhosConferidos > 0 ? 100 : 0;
  return Math.min(100, Math.floor((r.aparelhosConferidos * 100) / r.aparelhosEsperados));
}

export function tudoConfere(r: ResumoInventario): boolean {
  return r.aparelhosFaltando.length === 0 && r.aparelhosForaDoEstoque.length === 0 && r.naoEncontrados.length === 0
    && r.produtos.every((p) => p.diferenca === 0) && r.produtosNaoContados.length === 0;
}

/** Planilha do inventário (Exportar Excel): aparelhos e, se houver, acessórios. */
export function planilhaInventario(r: ResumoInventario): { cabecalho: string[]; linhas: (string | number | null)[][] } {
  const linhas: (string | number | null)[][] = linhasContagem(r).map((l) => [l.nome, l.codigo, l.noSistema, l.rotulo]);
  if (r.produtos.length + r.produtosNaoContados.length > 0) {
    linhas.push([], ['Acessório ou peça', 'No sistema', 'Contado', 'Diferença']);
    for (const p of r.produtos) linhas.push([p.nome, p.saldo, p.contado, p.diferenca]);
    for (const p of r.produtosNaoContados) linhas.push([p.nome, p.saldo, null, 'não bipado']);
  }
  return { cabecalho: ['Modelo', 'IMEI ou série', 'No sistema', 'Na contagem'], linhas };
}
