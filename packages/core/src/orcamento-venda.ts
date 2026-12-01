import { type Centavos, garantirCentavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import { diasRestantes, fimDaGarantia, type DataISO } from './garantia.ts';
import { simularCobranca, type TabelaTaxas } from './taxas.ts';
import type { VendaCalculada } from './venda.ts';

/** Validade oferecida no PDV, em dias. */
export const VALIDADES_ORCAMENTO: readonly number[] = [3, 7, 15, 30];

export interface ItemOrcamentoVenda { descricao: string; quantidade: number; preco: Centavos; total: Centavos }
export interface TrocaOrcamentoVenda { descricao: string; valor: Centavos }
export interface ParceladoOrcamento { parcelas: number; valorParcela: Centavos; total: Centavos }

/** O que o cliente vê no link: nada de custo, taxa, IMEI ou dados internos. */
export interface ResumoOrcamentoVenda {
  itens: ItemOrcamentoVenda[];
  subtotal: Centavos;
  desconto: Centavos;
  trocas: TrocaOrcamentoVenda[];
  /** A pagar: itens − desconto − troca. */
  total: Centavos;
  /** Maior parcelamento da maquininha padrão, já com a taxa; null sem maquininha ou sem nada a pagar. */
  parcelado: ParceladoOrcamento | null;
}

/** Maior parcelamento da maquininha em que a loja recebe pelo menos o total. */
export function parceladoDoOrcamento(total: Centavos, tabela: TabelaTaxas | null): ParceladoOrcamento | null {
  garantirCentavos(total, 'total');
  if (!tabela || total <= 0) return null;
  const maior = simularCobranca(total, tabela).filter((l) => l.forma === 'credito' && l.parcelas > 1).at(-1);
  return maior ? { parcelas: maior.parcelas, valorParcela: maior.cobranca.valorParcela, total: maior.cobranca.bruto } : null;
}

/** Monta o resumo a partir da venda já calculada (a troca entra como pagamento em `calcularVenda`). */
export function resumirOrcamentoVenda(venda: VendaCalculada, descricoes: readonly string[], trocas: readonly TrocaOrcamentoVenda[], tabela: TabelaTaxas | null): ResumoOrcamentoVenda {
  if (descricoes.length !== venda.itens.length) throw new ErroDominio('ORCAMENTO_INVALIDO', 'Os itens do orçamento não conferem. Monte o orçamento de novo.');
  const total = venda.total - trocas.reduce((a, t) => a + t.valor, 0);
  if (total < 0) throw new ErroDominio('TROCA_MAIOR_QUE_VENDA', 'O aparelho da troca vale mais que o orçamento.');
  return {
    itens: venda.itens.map((i, n) => ({ descricao: descricoes[n]!, quantidade: i.quantidade, preco: i.precoUnitario, total: i.bruto })),
    subtotal: venda.subtotal,
    desconto: venda.desconto,
    trocas: trocas.map((t) => ({ descricao: t.descricao, valor: t.valor })),
    total,
    parcelado: parceladoDoOrcamento(total, tabela),
  };
}

/** Último dia em que o orçamento vale (7 dias a partir de 30/11 = 07/12). */
export function validadeDoOrcamento(hoje: DataISO, dias: number): DataISO {
  if (!Number.isInteger(dias) || dias < 1 || dias > 90) throw new ErroDominio('VALIDADE_INVALIDA', 'A validade do orçamento vai de 1 a 90 dias.');
  return fimDaGarantia(hoje, dias + 1);
}

export type StatusOrcamentoVenda = 'aberto' | 'aceito' | 'vendido' | 'cancelado';
export type SituacaoOrcamentoVenda = StatusOrcamentoVenda | 'vencido';

/** Situação para a tela: "vencido" é o aberto que passou da validade (aceito continua valendo para a loja); venda cancelada cancela o orçamento. */
export function situacaoDoOrcamentoVenda(status: StatusOrcamentoVenda, validade: DataISO, hoje: DataISO, vendaCancelada = false): SituacaoOrcamentoVenda {
  if (status === 'vendido' && vendaCancelada) return 'cancelado';
  return status === 'aberto' && diasRestantes(validade, hoje) === 0 ? 'vencido' : status;
}

export const ROTULO_ORCAMENTO_VENDA: Readonly<Record<SituacaoOrcamentoVenda, string>> = {
  aberto: 'Aguardando cliente', aceito: 'Cliente quer comprar', vendido: 'Vendido', cancelado: 'Cancelado', vencido: 'Vencido',
};
