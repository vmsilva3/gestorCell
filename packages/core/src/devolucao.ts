import { ErroDominio } from './erros.ts';
import type { Centavos } from './dinheiro.ts';

/**
 * Devolução parcial: o cliente devolve parte dos itens de uma venda. O valor
 * de cada item é o que ele pagou de fato (o total da linha, já com o desconto
 * rateado), na proporção da quantidade. Quando volta a última unidade da
 * linha, devolve o que faltava do total, para os centavos fecharem certinho.
 * O banco (devolver_itens) faz a mesma conta e é quem grava.
 */
export interface LinhaVendida {
  /** Total pago na linha (preço × quantidade − desconto). */
  total: Centavos;
  quantidade: number;
  custoUnitario: Centavos;
  /** Já devolvido antes nesta linha. */
  devolvidaQtd: number;
  devolvidoValor: Centavos;
}

export function valorDaDevolucao(l: LinhaVendida, quantidade: number): { valor: Centavos; custo: Centavos } {
  const resta = l.quantidade - l.devolvidaQtd;
  if (!Number.isInteger(quantidade) || quantidade < 1) {
    throw new ErroDominio('DEVOLUCAO_QUANTIDADE', 'Informe quantas unidades o cliente está devolvendo.');
  }
  if (quantidade > resta) {
    throw new ErroDominio('DEVOLUCAO_ACIMA', resta === 0 ? 'Este item já foi todo devolvido.' : `Só restam ${resta} unidade(s) deste item para devolver.`);
  }
  const valor = quantidade === resta ? l.total - l.devolvidoValor : Math.floor((l.total * quantidade + Math.floor(l.quantidade / 2)) / l.quantidade);
  return { valor, custo: l.custoUnitario * quantidade };
}

/** Quanto ainda pode sair em reembolso: o que entrou em dinheiro, Pix, cartão ou sinal, menos o já devolvido. */
export function limiteDeReembolso(pagoReembolsavel: Centavos, jaDevolvido: Centavos): Centavos {
  return Math.max(0, pagoReembolsavel - jaDevolvido);
}

export const FORMAS_REEMBOLSO = ['dinheiro', 'pix'] as const;
export type FormaReembolso = (typeof FORMAS_REEMBOLSO)[number];
export const ROTULO_FORMA_REEMBOLSO: Readonly<Record<FormaReembolso, string>> = { dinheiro: 'Dinheiro', pix: 'Pix' };
