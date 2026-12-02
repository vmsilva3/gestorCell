import { garantirCentavos, type Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import type { DataISO } from './garantia.ts';
import { margemBps } from './precificacao.ts';

/**
 * Relatórios: período escolhido, exportação em CSV que abre direto no Excel
 * em português (separador ";", vírgula decimal, BOM para os acentos) e
 * aparelhos parados no estoque.
 */
export interface Periodo { de: DataISO; ate: DataISO }

/** Lê o período do filtro; sem datas, usa o mês de hoje. No máximo um ano. */
export function lerPeriodo(de: string | undefined, ate: string | undefined, hoje: DataISO): Periodo {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const inicio = de && iso.test(de) ? de : `${hoje.slice(0, 8)}01`;
  const fim = ate && iso.test(ate) ? ate : hoje;
  if (inicio > fim) throw new ErroDominio('PERIODO_INVERTIDO', 'A data inicial passa da final.');
  const dias = (Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000;
  if (dias > 366) throw new ErroDominio('PERIODO_LONGO', 'Escolha um período de até um ano.');
  return { de: inicio, ate: fim };
}

export type ValorCsv = string | number | null | { centavos: Centavos };

function celula(v: ValorCsv): string {
  if (v === null) return '';
  if (typeof v === 'object') {
    const negativo = v.centavos < 0;
    const abs = Math.abs(v.centavos);
    return `${negativo ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
  }
  const t = String(v);
  // fórmula começando com =, +, - ou @ vira texto (o Excel não executa)
  const seguro = /^[=+\-@]/.test(t) && typeof v === 'string' ? `'${t}` : t;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

/** CSV para Excel em português: ";" entre colunas, dinheiro com vírgula, BOM no início. */
export function gerarCsv(cabecalho: readonly string[], linhas: readonly (readonly ValorCsv[])[]): string {
  return '﻿' + [cabecalho.map(celula).join(';'), ...linhas.map((l) => l.map(celula).join(';'))].join('\r\n') + '\r\n';
}

/** Dias parado no estoque e a faixa para destacar (60+ atenção, 90+ parado). */
export function faixaParado(dias: number): 'normal' | 'atencao' | 'parado' {
  if (dias >= 90) return 'parado';
  if (dias >= 60) return 'atencao';
  return 'normal';
}

/**
 * Largura de cada barra horizontal do painel, em % da maior (inteiro de 0 a
 * 100). Valor positivo pequeno fica com um fio de 2% para não sumir.
 */
export function larguraDasBarras(valores: readonly number[]): number[] {
  const maior = Math.max(0, ...valores);
  return valores.map((v) => (maior > 0 && v > 0 ? Math.max(2, Math.round((v * 100) / maior)) : 0));
}

export type TipoDeItem = 'aparelho' | 'produto' | 'servico';
export const ROTULO_TIPO_DE_ITEM: Record<TipoDeItem, string> = { aparelho: 'Aparelhos', produto: 'Acessórios e peças', servico: 'Serviços' };

/** Linha de venda vendida no período, já sem o que foi devolvido. */
export interface VendidoPorTipo { tipo: TipoDeItem; total: Centavos; custo: Centavos }
export interface MargemDoTipo { tipo: TipoDeItem; rotulo: string; total: Centavos; lucro: Centavos; margemBps: number }

/**
 * Margem por tipo de item (aparelhos, acessórios e peças, serviços): preço
 * menos custo dos itens, antes das taxas da maquininha (a taxa é da venda
 * inteira, não do item). Na ordem fixa dos tipos; tipo sem venda não entra.
 */
export function margemPorTipo(linhas: readonly VendidoPorTipo[]): MargemDoTipo[] {
  const ordem: TipoDeItem[] = ['aparelho', 'produto', 'servico'];
  return ordem.flatMap((tipo) => {
    const doTipo = linhas.filter((l) => l.tipo === tipo);
    const total = doTipo.reduce((a, l) => a + garantirCentavos(l.total, 'total'), 0);
    const custo = doTipo.reduce((a, l) => a + garantirCentavos(l.custo, 'custo'), 0);
    if (total <= 0) return [];
    return [{ tipo, rotulo: ROTULO_TIPO_DE_ITEM[tipo], total, lucro: total - custo, margemBps: margemBps(total, custo) }];
  });
}
