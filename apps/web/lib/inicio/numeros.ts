// Textos do bloco "Vendas de hoje" e do mês até agora (Início e painel da loja).
import { formatarReaisCurto, mesAteAgora, nomeDoMes } from '@gestorcell/core';
import type { NumerosHoje, NumerosMes } from '@/components/PainelNumeros.tsx';
import { formatarPercentual } from '../formato.ts';
import type { PainelInicio } from './dados.ts';

export function numerosHoje(h: PainelInicio['hoje']): NumerosHoje | null {
  if (h.qtd === null && h.dinheiro === undefined) return null;
  return {
    total: h.total === null ? null : formatarReaisCurto(h.total),
    vendas: h.qtd === null ? null : String(h.qtd),
    lucro: h.lucro === null ? null : formatarReaisCurto(h.lucro),
    caixa: h.dinheiro === undefined ? null : h.dinheiro === null ? 'Fechado' : formatarReaisCurto(h.dinheiro),
  };
}

export function numerosMes(m: PainelInicio['mes'], hoje: string, verLucro: boolean, painel?: string): NumerosMes | null {
  if (!m) return null;
  const mes = nomeDoMes(hoje);
  const anterior = nomeDoMes(mesAteAgora(hoje).anterior.de);
  return {
    titulo: `${mes.charAt(0).toUpperCase()}${mes.slice(1)} até agora`,
    variacao: m.variacao === null ? null : m.variacao === 0 ? `igual a ${anterior}` : `${m.variacao > 0 ? '+' : ''}${m.variacao}% sobre ${anterior}`,
    queda: (m.variacao ?? 0) < 0,
    rotuloGrafico: `Vendas por dia de 1 a ${m.dias.length} de ${mes}; hoje em destaque`,
    alturas: m.alturas,
    faturamento: formatarReaisCurto(m.total),
    margem: !verLucro ? null : m.margemBps === null ? '—' : formatarPercentual(m.margemBps),
    painel,
  };
}
