// Tabela de contas do Financeiro (protótipo: Financeiro): textos de cada linha.
import type { SituacaoLancamento } from '@gestorcell/core';
import { numeroParcela } from './crediario-regras.ts';
import type { AbaContas, ContaNaLista } from './dados.ts';

/** Situação no feminino ("a conta"), como no protótipo. */
export const SITUACAO_CONTA: Readonly<Record<SituacaoLancamento, string>> = {
  vencido: 'Vencida', vence_hoje: 'Vence hoje', a_vencer: 'Em aberto', pago: 'Paga', cancelado: 'Cancelada',
};

/** De onde veio a conta (no lugar de "Forma", que a conta não guarda). */
export function origemConta(c: Pick<ContaNaLista, 'origem'>, aba: AbaContas): string {
  if (c.origem === 'migracao') return 'Sistema anterior';
  if (aba === 'crediario') return 'Crediário';
  return { manual: 'Manual', entrada: 'Entrada de aparelhos', venda: 'Venda no cartão', os: 'OS' }[c.origem];
}

/** Crediário: "Maria Souza · parcela 1 de 2"; as outras, a descrição. */
export function descricaoConta(c: Pick<ContaNaLista, 'descricao' | 'pessoa' | 'parcela' | 'parcelas'>, aba: AbaContas): string {
  if (aba !== 'crediario' || !c.pessoa) return c.descricao;
  const n = numeroParcela(c);
  return `${c.pessoa} · ${n.startsWith('Parcela') ? n.toLowerCase() : `parcela ${n}`}`;
}

export const lerAba = (t: string | undefined): AbaContas => (t === 'receber' || t === 'crediario' ? t : 'pagar');
