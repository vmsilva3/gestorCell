import { garantirCentavos, type Centavos } from './dinheiro.ts';
import type { Natureza } from './financeiro.ts';
import type { DataISO } from './garantia.ts';

/**
 * "Quanto sobrou" (DRE simples do mês): vendas − custo dos produtos − taxas
 * de cartão = margem; − despesas do mês (fixas e variáveis) + outras receitas
 * = quanto sobrou. Compra de estoque não é despesa: entra pelo custo do que
 * foi vendido.
 */
export interface EntradaDre {
  vendas: Centavos;
  custo: Centavos;
  taxas: Centavos;
  despesas: readonly { categoria: string; natureza: Natureza | null; valor: Centavos }[];
  outrasReceitas: Centavos;
  /** Devolvido aos clientes no mês (devolução parcial) e o custo do que voltou ao estoque. */
  devolucoes?: Centavos;
  custoDevolvido?: Centavos;
}

export interface Dre {
  vendas: Centavos;
  devolucoes: Centavos;
  custo: Centavos;
  taxas: Centavos;
  margem: Centavos;
  despesasFixas: Centavos;
  despesasVariaveis: Centavos;
  porCategoria: { categoria: string; natureza: Natureza | null; valor: Centavos }[];
  outrasReceitas: Centavos;
  sobrou: Centavos;
  /** Quanto sobrou sobre as vendas, em pontos-base. */
  margemLiquidaBps: number;
}

export function calcularDre(e: EntradaDre): Dre {
  const devolucoes = e.devolucoes ?? 0;
  const custoDevolvido = e.custoDevolvido ?? 0;
  for (const v of [e.vendas, e.custo, e.taxas, e.outrasReceitas, devolucoes, custoDevolvido]) garantirCentavos(v);
  const custo = e.custo - custoDevolvido;
  const agrupado = new Map<string, { categoria: string; natureza: Natureza | null; valor: Centavos }>();
  for (const d of e.despesas) {
    garantirCentavos(d.valor);
    const nome = d.categoria.trim() || 'Sem categoria';
    const chave = `${nome}|${d.natureza ?? ''}`;
    const atual = agrupado.get(chave) ?? { categoria: nome, natureza: d.natureza, valor: 0 };
    atual.valor += d.valor;
    agrupado.set(chave, atual);
  }
  const porCategoria = [...agrupado.values()].sort((a, b) => b.valor - a.valor);
  const despesasFixas = porCategoria.filter((d) => d.natureza === 'fixa').reduce((a, d) => a + d.valor, 0);
  const despesasVariaveis = porCategoria.filter((d) => d.natureza !== 'fixa').reduce((a, d) => a + d.valor, 0);
  const margem = e.vendas - devolucoes - custo - e.taxas;
  const sobrou = margem - despesasFixas - despesasVariaveis + e.outrasReceitas;
  return {
    vendas: e.vendas, devolucoes, custo, taxas: e.taxas, margem, despesasFixas, despesasVariaveis, porCategoria,
    outrasReceitas: e.outrasReceitas, sobrou,
    margemLiquidaBps: e.vendas - devolucoes <= 0 ? 0 : Math.round((sobrou * 10_000) / (e.vendas - devolucoes)),
  };
}

/** Primeiro e último dia do mês (AAAA-MM). */
export function limitesDoMes(mes: string): { inicio: DataISO; fim: DataISO } {
  const m = /^(\d{4})-(\d{2})$/.exec(mes);
  if (!m) throw new Error(`mês inválido: ${mes}`);
  const [a, n] = [Number(m[1]), Number(m[2])];
  const ultimo = new Date(Date.UTC(a, n, 0)).getUTCDate();
  return { inicio: `${m[1]}-${m[2]}-01`, fim: `${m[1]}-${m[2]}-${String(ultimo).padStart(2, '0')}` };
}

export interface ContaPrevista { tipo: 'pagar' | 'receber'; falta: Centavos; vencimento: DataISO }

export interface FaixaFluxo { rotulo: string; ate: DataISO | null; entradas: Centavos; saidas: Centavos; saldoFinal: Centavos }

function somarDias(data: DataISO, dias: number): DataISO {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Fluxo de caixa previsto: parte do saldo de hoje nas contas e soma o que
 * vence. O que já venceu e não foi pago entra numa faixa à parte (pode não
 * acontecer); depois 30, 60 e 90 dias, acumulando o saldo.
 */
export function projetarFluxo(saldoHoje: Centavos, contas: readonly ContaPrevista[], hoje: DataISO): { vencidas: FaixaFluxo; faixas: FaixaFluxo[] } {
  garantirCentavos(saldoHoje);
  const soma = (filtro: (c: ContaPrevista) => boolean) => {
    const f = contas.filter(filtro);
    return {
      entradas: f.filter((c) => c.tipo === 'receber').reduce((a, c) => a + c.falta, 0),
      saidas: f.filter((c) => c.tipo === 'pagar').reduce((a, c) => a + c.falta, 0),
    };
  };
  const v = soma((c) => c.vencimento < hoje);
  const vencidas = { rotulo: 'Vencidas', ate: null, ...v, saldoFinal: saldoHoje + v.entradas - v.saidas };
  let saldo = saldoHoje;
  let de = hoje;
  const faixas = [30, 60, 90].map((dias) => {
    const ate = somarDias(hoje, dias);
    const s = soma((c) => c.vencimento >= de && c.vencimento <= ate);
    saldo += s.entradas - s.saidas;
    const faixa = { rotulo: `Até ${dias} dias`, ate, ...s, saldoFinal: saldo };
    de = somarDias(ate, 1);
    return faixa;
  });
  return { vencidas, faixas };
}
