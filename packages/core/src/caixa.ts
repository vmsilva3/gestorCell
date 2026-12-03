import { type Centavos, garantirCentavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/** Formas de pagamento que passam pelo caixa. Crediário e troca chegam com as suas etapas. */
export const FORMAS_PAGAMENTO = ['dinheiro', 'pix', 'debito', 'credito'] as const;
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number];
export const ROTULO_FORMA: Readonly<Record<FormaPagamento, string>> = {
  dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito',
};

export const TIPOS_MOVIMENTO_CAIXA = ['abertura', 'suprimento', 'sangria', 'venda', 'estorno', 'sinal', 'recebimento', 'compra', 'compra_desfeita'] as const;
export type TipoMovimentoCaixa = (typeof TIPOS_MOVIMENTO_CAIXA)[number];
export const ROTULO_MOVIMENTO_CAIXA: Readonly<Record<TipoMovimentoCaixa, string>> = {
  abertura: 'Abertura (troco)', suprimento: 'Suprimento', sangria: 'Sangria', venda: 'Venda', estorno: 'Estorno', sinal: 'Sinal de OS', recebimento: 'Recebimento de crediário',
  compra: 'Compra de aparelho usado', compra_desfeita: 'Compra desfeita',
};

export interface MovimentoCaixa {
  tipo: TipoMovimentoCaixa;
  forma: FormaPagamento;
  /** Sempre positivo; o tipo diz se entra ou sai. */
  valor: Centavos;
}

/** Sangria, estorno e compra de aparelho usado tiram do caixa; o resto põe (a compra desfeita devolve). */
export function sinalDoMovimento(tipo: TipoMovimentoCaixa): 1 | -1 {
  return tipo === 'sangria' || tipo === 'estorno' || tipo === 'compra' ? -1 : 1;
}

export type PorForma = Record<FormaPagamento, Centavos>;

export function zeradoPorForma(): PorForma {
  return { dinheiro: 0, pix: 0, debito: 0, credito: 0 };
}

/** Quanto deve haver em cada forma, pelos movimentos do caixa. */
export function esperadoDoCaixa(movimentos: readonly MovimentoCaixa[]): PorForma {
  const r = zeradoPorForma();
  for (const m of movimentos) {
    garantirCentavos(m.valor);
    if (m.valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'Movimento de caixa precisa ser maior que zero.');
    r[m.forma] += sinalDoMovimento(m.tipo) * m.valor;
  }
  return r;
}

export interface Conferencia {
  esperado: PorForma;
  contado: PorForma;
  /** contado − esperado em cada forma (positivo = sobrou, negativo = faltou). */
  diferenca: PorForma;
  /** Soma das diferenças. */
  total: Centavos;
  /** Qualquer forma com diferença exige motivo no fechamento. */
  precisaMotivo: boolean;
}

/** Compara o contado com o esperado. Forma não informada conta como o esperado (nada a conferir). */
export function conferirFechamento(esperado: PorForma, contado: Partial<PorForma>): Conferencia {
  const c = zeradoPorForma();
  const d = zeradoPorForma();
  let total = 0;
  let precisaMotivo = false;
  for (const f of FORMAS_PAGAMENTO) {
    const v = contado[f] ?? esperado[f];
    garantirCentavos(v);
    if (v < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O valor contado não pode ser negativo.');
    c[f] = v;
    d[f] = v - esperado[f];
    total += d[f];
    if (d[f] !== 0) precisaMotivo = true;
  }
  return { esperado: { ...esperado }, contado: c, diferenca: d, total, precisaMotivo };
}

/** Sangria não pode tirar mais dinheiro do que há na gaveta. */
export function conferirSangria(valor: Centavos, dinheiroNoCaixa: Centavos): void {
  garantirCentavos(valor);
  if (valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'Informe um valor maior que zero.');
  if (valor > dinheiroNoCaixa) {
    throw new ErroDominio('SANGRIA_MAIOR_QUE_CAIXA', 'Não há esse valor em dinheiro no caixa. Confira o valor da sangria.');
  }
}
