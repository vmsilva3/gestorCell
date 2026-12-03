// Modelos de etiqueta (protótipo, tela 15): o que sai, em que tamanho e
// quantas cópias por aparelho. Puro: a tela e o banco só chamam.
import type { Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import { cobrarParaReceber, type TabelaTaxas } from './taxas.ts';

export const TAMANHOS_ETIQUETA = ['50x25', '50x30', '60x40', '100x50', 'a4'] as const;
export type TamanhoEtiqueta = (typeof TAMANHOS_ETIQUETA)[number];

/** Medida de uma etiqueta em mm; a A4 é a folha 6180 (3 colunas, 30 por folha). */
export const MEDIDA_ETIQUETA: Readonly<Record<TamanhoEtiqueta, { largura: number; altura: number; rotulo: string; ajuda: string }>> = {
  '50x25': { largura: 50, altura: 25, rotulo: '50 × 25 mm', ajuda: 'Térmica, uma por vez.' },
  '50x30': { largura: 50, altura: 30, rotulo: '50 × 30 mm', ajuda: 'Térmica, uma por vez.' },
  '60x40': { largura: 60, altura: 40, rotulo: '60 × 40 mm', ajuda: 'Térmica, uma por vez.' },
  '100x50': { largura: 100, altura: 50, rotulo: '100 × 50 mm', ajuda: 'Térmica, uma por vez.' },
  a4: { largura: 66.7, altura: 25.4, rotulo: 'A4 (3 colunas)', ajuda: 'Folha adesiva 6180: 66,7 × 25,4 mm, 30 por folha.' },
};

export const CAMPOS_ETIQUETA = ['modelo', 'condicao', 'bateria', 'preco', 'parcelado', 'codigo_barras', 'qr', 'logo'] as const;
export type CampoEtiqueta = (typeof CAMPOS_ETIQUETA)[number];

export type UsoEtiqueta = 'aparelho' | 'produto';

export const ROTULO_CAMPO_ETIQUETA: Readonly<Record<CampoEtiqueta, string>> = {
  modelo: 'Modelo',
  condicao: 'Condição',
  bateria: 'Bateria',
  preco: 'Preço',
  parcelado: 'Preço parcelado',
  codigo_barras: 'Código de barras do IMEI',
  qr: 'QR Code (abre a ficha)',
  logo: 'Logo da loja',
};

/** Condição e bateria só existem no aparelho. */
export function camposDoUso(uso: UsoEtiqueta): readonly CampoEtiqueta[] {
  return uso === 'aparelho' ? CAMPOS_ETIQUETA : CAMPOS_ETIQUETA.filter((c) => c !== 'condicao' && c !== 'bateria');
}

export function rotuloCampo(campo: CampoEtiqueta, uso: UsoEtiqueta): string {
  if (campo === 'codigo_barras' && uso === 'produto') return 'Código de barras';
  if (campo === 'modelo' && uso === 'produto') return 'Nome do produto';
  return ROTULO_CAMPO_ETIQUETA[campo];
}

export interface ModeloEtiqueta {
  nome: string;
  uso: UsoEtiqueta;
  tamanho: TamanhoEtiqueta;
  campos: CampoEtiqueta[];
  /** Parcelas do "Preço parcelado" (2 a 24). */
  parcelas: number;
  /** Cópias de cada aparelho (1 a 10); produto já vem com a quantidade. */
  copias: number;
  padrao: boolean;
}

/**
 * Modelos com que toda loja nasce. O teste etiqueta.test.ts confere esta
 * lista com a função modelos_etiqueta_padrao() da migração 0049.
 */
export const MODELOS_ETIQUETA_PADRAO: readonly ModeloEtiqueta[] = [
  { nome: 'Vitrine', uso: 'aparelho', tamanho: '60x40', campos: ['modelo', 'condicao', 'bateria', 'preco', 'codigo_barras', 'qr'], parcelas: 10, copias: 1, padrao: true },
  { nome: 'Acessórios', uso: 'produto', tamanho: '50x25', campos: ['modelo', 'preco', 'codigo_barras'], parcelas: 10, copias: 1, padrao: true },
  { nome: 'Interna', uso: 'aparelho', tamanho: '50x25', campos: ['modelo', 'codigo_barras', 'qr'], parcelas: 10, copias: 1, padrao: false },
];

export const MAX_NOME_MODELO_ETIQUETA = 30;

const ehTamanho = (v: unknown): v is TamanhoEtiqueta => typeof v === 'string' && (TAMANHOS_ETIQUETA as readonly string[]).includes(v);
const ehCampo = (v: unknown): v is CampoEtiqueta => typeof v === 'string' && (CAMPOS_ETIQUETA as readonly string[]).includes(v);

/** Confere e arruma o que veio do formulário. Campo que não é do uso sai. */
export function validarModeloEtiqueta(d: { nome: unknown; uso: unknown; tamanho: unknown; campos: unknown; parcelas: unknown; copias: unknown }): Omit<ModeloEtiqueta, 'padrao'> {
  const nome = typeof d.nome === 'string' ? d.nome.replace(/\s+/g, ' ').trim() : '';
  if (nome.length === 0) throw new ErroDominio('NOME_OBRIGATORIO', 'Dê um nome ao modelo (ex.: Vitrine).');
  if (nome.length > MAX_NOME_MODELO_ETIQUETA) throw new ErroDominio('NOME_LONGO', `O nome do modelo vai até ${MAX_NOME_MODELO_ETIQUETA} letras.`);
  if (d.uso !== 'aparelho' && d.uso !== 'produto') throw new ErroDominio('USO_INVALIDO', 'Escolha se o modelo é para aparelhos ou produtos.');
  if (!ehTamanho(d.tamanho)) throw new ErroDominio('TAMANHO_INVALIDO', 'Escolha um dos tamanhos da lista.');
  const lista = Array.isArray(d.campos) ? d.campos : [];
  const doUso = camposDoUso(d.uso);
  const campos = doUso.filter((c) => lista.includes(c));
  if (lista.some((c) => !ehCampo(c))) throw new ErroDominio('CAMPO_INVALIDO', 'Há um item da etiqueta que não existe. Recarregue a página.');
  if (campos.length === 0) throw new ErroDominio('ETIQUETA_VAZIA', 'Marque pelo menos um item para sair na etiqueta.');
  const parcelas = Number(d.parcelas);
  if (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 24) throw new ErroDominio('PARCELAS_INVALIDAS', 'O preço parcelado vai de 2 a 24 parcelas.');
  const copias = Number(d.copias);
  if (!Number.isInteger(copias) || copias < 1 || copias > 10) throw new ErroDominio('COPIAS_INVALIDAS', 'Cópias por aparelho: de 1 a 10.');
  return { nome, uso: d.uso, tamanho: d.tamanho, campos, parcelas, copias };
}

export interface ParcelaEtiqueta {
  parcelas: number;
  valorParcela: Centavos;
  total: Centavos;
}

/**
 * "ou 10x de R$ 372,90": a loja recebe o preço da etiqueta e o cliente paga a
 * taxa da maquininha (a mesma conta da Calculadora de cobrança). Sem taxa
 * cadastrada para esse número de parcelas, não sai (null).
 */
export function parcelaDaEtiqueta(preco: Centavos | null, tabela: TabelaTaxas | null, parcelas: number): ParcelaEtiqueta | null {
  if (preco === null || preco <= 0 || tabela === null) return null;
  const bps = tabela.creditoBps[parcelas - 1];
  if (bps === undefined) return null;
  const c = cobrarParaReceber(preco, bps, parcelas);
  return { parcelas, valorParcela: c.valorParcela, total: c.bruto };
}

/** Quantas etiquetas cada aparelho gera (as cópias), sem passar do limite. */
export function repetirCopias<T>(itens: readonly T[], copias: number, limite: number): T[] {
  const n = Math.max(1, Math.min(10, Math.trunc(copias) || 1));
  const saida: T[] = [];
  for (const item of itens) for (let i = 0; i < n && saida.length < limite; i++) saida.push(item);
  return saida;
}
