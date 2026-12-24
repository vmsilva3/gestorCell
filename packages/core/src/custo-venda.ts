import { type Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/**
 * Custos da venda: o que a loja paga para fechar a venda e o cliente não vê
 * (brinde comprado fora, frete). Baixam o lucro e a comissão sobre o lucro,
 * sem mudar o total cobrado nem o recibo. O brinde que está no estoque não
 * entra aqui: vai como item da venda a R$ 0,00 e leva o custo dele.
 */
export type TipoCustoVenda = 'brinde' | 'frete' | 'outro';
/** O que fazer em Contas a pagar: usar uma conta já lançada, criar uma ou nada. */
export type ContaDoCusto = 'ligar' | 'criar' | 'nenhuma';

export const TIPOS_CUSTO_VENDA: readonly TipoCustoVenda[] = ['brinde', 'frete', 'outro'];
export const ROTULO_CUSTO_VENDA: Readonly<Record<TipoCustoVenda, string>> = { brinde: 'Brinde', frete: 'Frete', outro: 'Outro' };
export const MAXIMO_CUSTOS_VENDA = 20;
export const DESCRICAO_CUSTO_MAXIMA = 60;
/** R$ 1.000.000,00: acima disso é erro de digitação (o banco confere igual). */
export const VALOR_CUSTO_MAXIMO: Centavos = 100_000_000;

export interface CustoVenda {
  tipo: TipoCustoVenda;
  descricao: string;
  valor: Centavos;
  conta: ContaDoCusto;
  /** Conta a pagar já lançada; só com `conta: 'ligar'`. */
  lancamentoId: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Confere um custo vindo da tela. */
export function lerCustoVenda(bruto: unknown): CustoVenda {
  const x = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  const tipo = TIPOS_CUSTO_VENDA.find((t) => t === x.tipo);
  if (!tipo) throw new ErroDominio('CUSTO_TIPO', 'Escolha se o custo é brinde, frete ou outro.');
  const descricao = typeof x.descricao === 'string' ? x.descricao.replace(/\s+/g, ' ').trim() : '';
  if (descricao.length < 2 || descricao.length > DESCRICAO_CUSTO_MAXIMA) {
    throw new ErroDominio('CUSTO_DESCRICAO', `Escreva o que é o custo (2 a ${DESCRICAO_CUSTO_MAXIMA} letras).`);
  }
  const valor = x.valor;
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor <= 0 || valor > VALOR_CUSTO_MAXIMO) {
    throw new ErroDominio('CUSTO_VALOR', 'Informe um valor maior que zero.');
  }
  const conta: ContaDoCusto = x.conta === 'ligar' || x.conta === 'criar' ? x.conta : 'nenhuma';
  const lancamentoId = conta === 'ligar' && typeof x.lancamentoId === 'string' && UUID.test(x.lancamentoId) ? x.lancamentoId : null;
  if (conta === 'ligar' && lancamentoId === null) throw new ErroDominio('CUSTO_SEM_CONTA', 'Escolha a conta já lançada.');
  return { tipo, descricao, valor, conta, lancamentoId };
}

export function lerCustosVenda(bruto: unknown): CustoVenda[] {
  if (!Array.isArray(bruto)) return [];
  if (bruto.length > MAXIMO_CUSTOS_VENDA) throw new ErroDominio('CUSTOS_DEMAIS', `Lance até ${MAXIMO_CUSTOS_VENDA} custos por venda.`);
  return bruto.map(lerCustoVenda);
}

export const somarCustosVenda = (custos: readonly { valor: Centavos }[]): Centavos => custos.reduce((a, c) => a + c.valor, 0);
