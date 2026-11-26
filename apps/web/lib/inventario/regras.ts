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
  if (r.situacao === 'conferido') return { texto: `${r.nome}: conferido.`, ok: true };
  if (r.situacao === 'repetido') return { texto: `${r.nome}: já tinha sido bipado.`, ok: false };
  return { texto: `${r.nome} está como "${r.status}" e não deveria estar na loja.`, ok: false };
}

export interface ResumoInventario {
  aparelhosEsperados: number;
  aparelhosConferidos: number;
  aparelhosFaltando: { id: string; nome: string; codigo: string | null }[];
  aparelhosForaDoEstoque: { id: string; nome: string; status: string }[];
  naoEncontrados: string[];
  produtos: { id: string; nome: string; saldo: number; contado: number; diferenca: number }[];
  produtosNaoContados: { id: string; nome: string; saldo: number }[];
}

/** Junta o que o sistema espera com o que foi bipado. */
export function calcularResumo(entrada: {
  emEstoque: { id: string; nome: string; codigo: string | null }[];
  lidosAparelhos: { id: string; nome: string; status: string; emEstoque: boolean }[];
  naoEncontrados: string[];
  produtosContados: { id: string; nome: string; saldo: number; contado: number }[];
  produtosComSaldo: { id: string; nome: string; saldo: number }[];
}): ResumoInventario {
  const lidos = new Set(entrada.lidosAparelhos.map((a) => a.id));
  const contados = new Set(entrada.produtosContados.map((p) => p.id));
  return {
    aparelhosEsperados: entrada.emEstoque.length,
    aparelhosConferidos: entrada.emEstoque.filter((a) => lidos.has(a.id)).length,
    aparelhosFaltando: entrada.emEstoque.filter((a) => !lidos.has(a.id)),
    aparelhosForaDoEstoque: entrada.lidosAparelhos.filter((a) => !a.emEstoque).map(({ id, nome, status }) => ({ id, nome, status })),
    naoEncontrados: [...new Set(entrada.naoEncontrados)],
    produtos: entrada.produtosContados.map((p) => ({ ...p, diferenca: p.contado - p.saldo })),
    produtosNaoContados: entrada.produtosComSaldo.filter((p) => !contados.has(p.id) && p.saldo > 0),
  };
}

export function tudoConfere(r: ResumoInventario): boolean {
  return r.aparelhosFaltando.length === 0 && r.aparelhosForaDoEstoque.length === 0 && r.naoEncontrados.length === 0
    && r.produtos.every((p) => p.diferenca === 0) && r.produtosNaoContados.length === 0;
}
