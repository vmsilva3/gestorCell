import type { Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import type { DataISO } from './garantia.ts';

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
