import { formatarReais, garantirCentavos, type Centavos } from './dinheiro.ts';
import type { DataISO } from './garantia.ts';
import { margemBps } from './precificacao.ts';

/**
 * Início da loja: saudação, período do mês e comparação com o mês anterior.
 * Tudo puro; as datas são as da loja (São Paulo).
 */

/** "mais de 30 dias": a partir do 31º dia sem vender o aparelho vira pendência. */
export const DIAS_PARADO_INICIO = 30;

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'] as const;

export function saudacao(hora: number): 'Bom dia' | 'Boa tarde' | 'Boa noite' {
  if (hora >= 5 && hora < 12) return 'Bom dia';
  if (hora >= 12 && hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Hora cheia (0 a 23) no fuso da loja. */
export function horaNoFuso(agora: Date = new Date(), fuso = 'America/Sao_Paulo'): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: fuso, hour: '2-digit', hourCycle: 'h23' }).format(agora));
}

export function nomeDoMes(data: DataISO): string {
  return MESES[Number(data.slice(5, 7)) - 1] ?? '';
}

/** "Sexta, 20 de novembro". */
export function dataPorExtenso(data: DataISO): string {
  return `${DIAS[new Date(`${data}T00:00:00Z`).getUTCDay()]}, ${Number(data.slice(8, 10))} de ${nomeDoMes(data)}`;
}

/** Do dia 1 até hoje, e os mesmos dias do mês anterior (que pode ser mais curto). */
export function mesAteAgora(hoje: DataISO): { atual: { de: DataISO; ate: DataISO }; anterior: { de: DataISO; ate: DataISO } } {
  const [ano, mes, dia] = hoje.split('-').map(Number) as [number, number, number];
  const ultimo = new Date(Date.UTC(ano, mes - 1, 0)); // último dia do mês anterior
  const prefixo = ultimo.toISOString().slice(0, 8);
  return {
    atual: { de: `${hoje.slice(0, 8)}01`, ate: hoje },
    anterior: { de: `${prefixo}01`, ate: `${prefixo}${String(Math.min(dia, ultimo.getUTCDate())).padStart(2, '0')}` },
  };
}

export interface DiaDeVendas { data: DataISO; qtd: number; total: Centavos; lucro: Centavos }
export interface ResumoDoMes {
  total: Centavos;
  /** Lucro após custo e taxas sobre o faturamento; null sem faturamento. */
  margemBps: number | null;
  /** Comparação em % inteiro; null quando o mês anterior não teve venda. */
  variacao: number | null;
  /** Total de cada dia, do dia 1 até hoje (dia sem venda entra com zero). */
  dias: Centavos[];
}

export function resumoDoMes(linhas: readonly DiaDeVendas[], hoje: DataISO): ResumoDoMes {
  const p = mesAteAgora(hoje);
  const dentro = (l: DiaDeVendas, x: { de: DataISO; ate: DataISO }) => l.data >= x.de && l.data <= x.ate;
  const soma = (ls: readonly DiaDeVendas[], k: 'total' | 'lucro') => ls.reduce((a, l) => a + l[k], 0);
  const atual = linhas.filter((l) => dentro(l, p.atual));
  const total = soma(atual, 'total');
  const antes = soma(linhas.filter((l) => dentro(l, p.anterior)), 'total');
  const dias = Array<Centavos>(Number(hoje.slice(8, 10))).fill(0);
  for (const l of atual) { const i = Number(l.data.slice(8, 10)) - 1; dias[i] = (dias[i] ?? 0) + l.total; }
  return {
    total,
    margemBps: total > 0 ? margemBps(total, total - soma(atual, 'lucro')) : null,
    variacao: antes > 0 ? Math.round(((total - antes) * 100) / antes) : null,
    dias,
  };
}

/** Altura de cada barra do gráfico em pixels; venda nenhuma fica com um fio. */
export function alturasDoGrafico(valores: readonly Centavos[], maximo: number): number[] {
  const maior = Math.max(0, ...valores);
  return valores.map((v) => (maior > 0 && v > 0 ? Math.max(2, Math.round((v / maior) * maximo)) : 2));
}

/** Como no Início: "R$ 9.200" quando não há centavos, "R$ 9.200,50" quando há. */
export function formatarReaisCurto(valor: Centavos): string {
  garantirCentavos(valor);
  const texto = formatarReais(valor);
  return valor % 100 === 0 ? texto.slice(0, -3) : texto;
}

/** Mensagem para avisar que o reparo ficou pronto (a loja manda pelo WhatsApp). */
export function mensagemOsPronta(d: { cliente: string; loja: string; aparelho: string; numero: number; link: string }): string {
  const primeiro = d.cliente.trim().split(/\s+/)[0] ?? '';
  return `Olá, ${primeiro}! Seu ${d.aparelho} está pronto na ${d.loja} (OS ${String(d.numero).padStart(6, '0')}). Pode vir retirar. Detalhes aqui:\n${d.link}`;
}
