// Regras das ações da Ficha do aparelho. Puras; o banco confere de novo
// (transições e motivo da baixa nos gatilhos da migração 0001).
import { ErroDominio, lerReais, MOTIVOS_BAIXA_PADRAO, TRANSICOES, type Centavos, type StatusItem } from '@gestorcell/core';

/**
 * Mudanças que se fazem à mão na ficha. Vendido e devolvido vêm da venda
 * (etapa 2); baixado tem ação própria, com motivo, e sair da baixa também
 * ("Estornar baixa", só pela função do banco).
 */
const MANUAIS: readonly StatusItem[] = ['disponivel', 'em_revisao', 'em_conserto', 'reservado'];

export function transicoesManuais(status: StatusItem): StatusItem[] {
  if (status === 'baixado') return [];
  return TRANSICOES[status].filter((s) => MANUAIS.includes(s));
}

export function podeDarBaixa(status: StatusItem): boolean {
  return TRANSICOES[status].includes('baixado');
}

export function lerStatusManual(atual: StatusItem, pedido: unknown): StatusItem {
  const para = typeof pedido === 'string' ? (pedido as StatusItem) : null;
  if (!para || !transicoesManuais(atual).includes(para)) {
    throw new ErroDominio('TRANSICAO_INVALIDA', 'Essa mudança de situação não é permitida para este aparelho.');
  }
  return para;
}

/**
 * Motivo da baixa: um dos motivos da lista da loja (Configurações › Listas),
 * com observação opcional ("Perda: caiu na bancada").
 */
export function montarMotivoBaixa(motivo: unknown, observacao: unknown, permitidos: readonly string[] = MOTIVOS_BAIXA_PADRAO): string {
  const m = typeof motivo === 'string' ? motivo : '';
  if (!permitidos.includes(m)) {
    throw new ErroDominio('BAIXA_SEM_MOTIVO', 'Escolha o motivo da baixa.');
  }
  const obs = typeof observacao === 'string' ? observacao.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  return obs ? `${m}: ${obs}` : m;
}

/** Preço novo: vazio tira o preço (aparelho "sem preço"). */
export function lerPrecoNovo(texto: unknown): Centavos | null {
  const t = typeof texto === 'string' ? texto.trim() : '';
  if (!t) return null;
  const v = lerReais(t);
  if (v < 0) throw new ErroDominio('PRECO_INVALIDO', 'O preço não pode ser negativo.');
  return v;
}

/** Marcadores do aparelho: até 10, de 1 a 30 letras, sem repetir (o banco confere de novo). */
export const MAX_MARCADORES = 10;

export function limparMarcador(texto: unknown): string {
  const t = typeof texto === 'string' ? texto.replace(/\s+/g, ' ').trim() : '';
  if (!t) throw new ErroDominio('MARCADOR_VAZIO', 'Escreva o marcador, como "Bateria trocada".');
  if (t.length > 30) throw new ErroDominio('MARCADOR_LONGO', 'Use no máximo 30 letras no marcador.');
  return t;
}

/** Acrescenta ou tira um marcador da lista atual. Repetido (sem diferenciar maiúsculas) não entra. */
export function mudarMarcadores(atuais: readonly string[], op: 'incluir' | 'tirar', texto: unknown): string[] {
  const m = limparMarcador(texto);
  const igual = (x: string) => x.toLowerCase() === m.toLowerCase();
  if (op === 'tirar') return atuais.filter((x) => !igual(x));
  if (atuais.some(igual)) return [...atuais];
  if (atuais.length >= MAX_MARCADORES) throw new ErroDominio('MARCADORES_DEMAIS', `Cada aparelho tem no máximo ${MAX_MARCADORES} marcadores. Tire um antes.`);
  return [...atuais, m];
}

/** Sugestões do "+ Adicionar" marcador: primeiro as etiquetas da lista da loja
 * (Configurações), depois as já usadas em aparelhos, sem repetir (maiúscula não conta). */
export function juntarSugestoes(daLista: readonly string[], usadas: readonly string[]): string[] {
  const vistas = new Set<string>();
  const r: string[] = [];
  for (const m of [...daLista, ...usadas]) {
    const k = m.toLocaleLowerCase('pt-BR');
    if (!vistas.has(k)) { vistas.add(k); r.push(m); }
  }
  return r;
}
