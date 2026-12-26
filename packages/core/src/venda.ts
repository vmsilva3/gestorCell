import { type FormaPagamento } from './caixa.ts';
import { type Centavos, type PontosBase, garantirCentavos, percentualDe, ratear } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import { margemBps } from './precificacao.ts';
import { cobrarParaReceber, taxaSobre } from './taxas.ts';

export interface ItemVendaInformado {
  /** Chave do item no carrinho (aparelho ou produto). */
  chave: string;
  quantidade: number;
  /** Preço de cada unidade, já com a edição de preço, antes do desconto da venda. */
  precoUnitario: Centavos;
  /** Custo de cada unidade (para o lucro; o banco usa o custo dele ao gravar). */
  custoUnitario: Centavos;
}

export type DescontoInformado = { tipo: 'valor'; valor: Centavos } | { tipo: 'percentual'; bps: PontosBase };

/** Forma de pagamento na venda: as do caixa e a troca (aparelho do cliente entra como parte do pagamento). */
export type FormaVenda = FormaPagamento | 'troca' | 'sinal' | 'crediario';

export interface PagamentoInformado {
  forma: FormaVenda;
  valor: Centavos;
  /** Cartão: parcelas e taxa da maquininha para essa forma e parcelas. */
  parcelas?: number;
  taxaBps?: PontosBase;
}

export interface ItemCalculado extends ItemVendaInformado {
  bruto: Centavos;
  /** Parte do desconto da venda que coube a este item (rateio pelo valor). */
  desconto: Centavos;
  total: Centavos;
}

export interface PagamentoCalculado extends PagamentoInformado {
  /** Taxa da maquininha em centavos (zero fora do cartão). */
  taxa: Centavos;
  liquido: Centavos;
}

export interface VendaCalculada {
  itens: ItemCalculado[];
  subtotal: Centavos;
  desconto: Centavos;
  /** Desconto em pontos-base sobre o subtotal (para conferir o limite). */
  descontoBps: number;
  total: Centavos;
  /** Pagamentos já sem o troco (o dinheiro fica só com o que faltava). */
  pagamentos: PagamentoCalculado[];
  pago: Centavos;
  /** Quanto falta pagar (0 quando fechou). */
  restante: Centavos;
  troco: Centavos;
  taxas: Centavos;
  /** Itens e custos da venda (brinde, frete). */
  custo: Centavos;
  /** Parte do custo que veio dos custos da venda. */
  custosDaVenda: Centavos;
  /** total − taxas − custo. */
  lucro: Centavos;
  margemBps: number;
}

function inteiroPositivo(n: number, campo: string): void {
  if (!Number.isSafeInteger(n) || n < 1) throw new ErroDominio('QUANTIDADE_INVALIDA', `${campo} precisa ser um inteiro maior que zero.`);
}

/**
 * Totais da venda. O desconto é da venda toda e é rateado entre os itens pelo
 * valor. Pagamento a mais só é aceito em dinheiro e vira troco.
 */
export function calcularVenda(entrada: { itens: readonly ItemVendaInformado[]; desconto: DescontoInformado | null; pagamentos: readonly PagamentoInformado[]; custosDaVenda?: Centavos }): VendaCalculada {
  if (entrada.itens.length === 0) throw new ErroDominio('VENDA_VAZIA', 'Adicione pelo menos um item à venda.');
  const brutos = entrada.itens.map((i) => {
    inteiroPositivo(i.quantidade, 'A quantidade');
    garantirCentavos(i.precoUnitario, 'preço');
    garantirCentavos(i.custoUnitario, 'custo');
    if (i.precoUnitario < 0) throw new ErroDominio('PRECO_NEGATIVO', 'O preço não pode ser negativo.');
    return i.precoUnitario * i.quantidade;
  });
  const subtotal = brutos.reduce((a, b) => a + b, 0);

  let desconto = 0;
  if (entrada.desconto?.tipo === 'valor') desconto = garantirCentavos(entrada.desconto.valor, 'desconto');
  else if (entrada.desconto?.tipo === 'percentual') desconto = percentualDe(subtotal, entrada.desconto.bps);
  if (desconto < 0) throw new ErroDominio('DESCONTO_INVALIDO', 'O desconto não pode ser negativo.');
  if (desconto > subtotal) throw new ErroDominio('DESCONTO_MAIOR_QUE_VENDA', 'O desconto não pode passar do valor da venda.');
  const partes = ratear(desconto, brutos);
  const itens = entrada.itens.map((i, n) => ({ ...i, bruto: brutos[n]!, desconto: partes[n]!, total: brutos[n]! - partes[n]! }));
  const total = subtotal - desconto;

  for (const p of entrada.pagamentos) {
    garantirCentavos(p.valor, 'pagamento');
    if (p.valor <= 0) throw new ErroDominio('PAGAMENTO_INVALIDO', 'Cada pagamento precisa ser maior que zero.');
    if ((p.forma === 'debito' || p.forma === 'credito') && p.taxaBps === undefined) {
      throw new ErroDominio('PAGAMENTO_SEM_TAXA', 'Escolha a maquininha do pagamento no cartão.');
    }
  }
  const trocas = entrada.pagamentos.filter((p) => p.forma === 'troca').reduce((a, p) => a + p.valor, 0);
  if (trocas > total) {
    throw new ErroDominio('TROCA_MAIOR_QUE_VENDA', 'O aparelho da troca vale mais que a venda. Registre a compra pela Entrada de aparelhos.');
  }
  const informado = entrada.pagamentos.reduce((a, p) => a + p.valor, 0);
  const dinheiro = entrada.pagamentos.filter((p) => p.forma === 'dinheiro').reduce((a, p) => a + p.valor, 0);
  const excesso = Math.max(0, informado - total);
  if (excesso > dinheiro) {
    throw new ErroDominio('PAGAMENTO_A_MAIS', 'Os pagamentos passam do total. Só o dinheiro pode passar (vira troco).');
  }
  // o troco sai do dinheiro, de trás para frente
  let tirar = excesso;
  const efetivos = [...entrada.pagamentos].reverse().map((p) => {
    if (tirar > 0 && p.forma === 'dinheiro') {
      const t = Math.min(tirar, p.valor);
      tirar -= t;
      return { ...p, valor: p.valor - t };
    }
    return p;
  }).reverse().filter((p) => p.valor > 0);

  const pagamentos = efetivos.map((p) => {
    const taxa = p.taxaBps !== undefined && (p.forma === 'debito' || p.forma === 'credito') ? taxaSobre(p.valor, p.taxaBps) : 0;
    return { ...p, taxa, liquido: p.valor - taxa };
  });
  const pago = pagamentos.reduce((a, p) => a + p.valor, 0);
  const taxas = pagamentos.reduce((a, p) => a + p.taxa, 0);
  const custosDaVenda = garantirCentavos(entrada.custosDaVenda ?? 0, 'custos da venda');
  if (custosDaVenda < 0) throw new ErroDominio('CUSTO_VALOR', 'O custo da venda não pode ser negativo.');
  const custo = itens.reduce((a, i) => a + i.custoUnitario * i.quantidade, 0) + custosDaVenda;
  const lucro = total - taxas - custo;
  return {
    itens, subtotal, desconto,
    descontoBps: subtotal === 0 ? 0 : Math.round((desconto * 10_000) / subtotal),
    total, pagamentos, pago,
    restante: Math.max(0, total - pago),
    troco: excesso,
    taxas, custo, custosDaVenda, lucro,
    margemBps: total === 0 ? 0 : margemBps(total - taxas, custo),
  };
}

/** Desconto acima do limite da loja só com a permissão "Dar desconto acima do limite". */
export function conferirDesconto(descontoBps: number, limiteBps: PontosBase, podeAcima: boolean): void {
  if (descontoBps > limiteBps && !podeAcima) {
    const pct = (limiteBps / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    throw new ErroDominio('DESCONTO_ACIMA_DO_LIMITE', `O desconto passa do limite de ${pct}%. Peça a quem pode liberar.`);
  }
}

/** Pronta para finalizar: tem item e o pagamento fecha o total. */
export function vendaFechada(v: VendaCalculada): boolean {
  return v.itens.length > 0 && v.restante === 0 && v.pago === v.total;
}

export const ROTULO_FORMA_VENDA: Readonly<Record<FormaVenda, string>> = {
  dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito', troca: 'Troca', sinal: 'Sinal (pago antes)', crediario: 'Crediário',
};

/**
 * "Usar na venda" da calculadora com a taxa repassada ao cliente: sobe o preço
 * de um item para o total da venda crescer pelo menos `acrescimo`, com a menor
 * subida possível. Vai no item de quantidade 1 de maior valor (em geral, o
 * aparelho); sem item assim, no item de maior valor, por unidade (aí o total
 * pode crescer alguns centavos a mais, devolvidos em `acrescimoReal`).
 */
export function repassarTaxaNoPreco(entrada: {
  itens: readonly ItemVendaInformado[];
  desconto: DescontoInformado | null;
  acrescimo: Centavos;
}): { chave: string; precoUnitario: Centavos; acrescimoReal: Centavos } {
  garantirCentavos(entrada.acrescimo, 'acréscimo');
  if (entrada.acrescimo < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O acréscimo não pode ser negativo.');
  if (entrada.desconto?.tipo === 'percentual' && entrada.desconto.bps >= 10_000) {
    throw new ErroDominio('DESCONTO_TOTAL', 'Com 100% de desconto não dá para repassar a taxa no preço.');
  }
  const totalCom = (chave: string, preco: Centavos) => calcularVenda({
    itens: entrada.itens.map((i) => (i.chave === chave ? { ...i, precoUnitario: preco } : i)),
    desconto: entrada.desconto, pagamentos: [],
  }).total;
  const antes = calcularVenda({ itens: entrada.itens, desconto: entrada.desconto, pagamentos: [] }).total;
  const valor = (i: ItemVendaInformado) => i.precoUnitario * i.quantidade;
  const maior = (lista: readonly ItemVendaInformado[]) => lista.reduce((a, b) => (valor(b) > valor(a) ? b : a));
  const unitarios = entrada.itens.filter((i) => i.quantidade === 1);
  const item = maior(unitarios.length > 0 ? unitarios : entrada.itens);
  const alvo = antes + entrada.acrescimo;
  const pct = entrada.desconto?.tipo === 'percentual' ? entrada.desconto.bps : 0;
  // estimativa e ajuste fino (arredondamento do desconto percentual)
  let preco = item.precoUnitario + Math.ceil((entrada.acrescimo * 10_000) / (10_000 - pct) / item.quantidade);
  while (totalCom(item.chave, preco) < alvo) preco += 1;
  while (preco > item.precoUnitario && totalCom(item.chave, preco - 1) >= alvo) preco -= 1;
  return { chave: item.chave, precoUnitario: preco, acrescimoReal: totalCom(item.chave, preco) - antes };
}

/**
 * Caixinha "Repassar a taxa para o cliente" do pagamento no crédito. Cada
 * pagamento chega com a parte do preço que ele cobre (o que a loja quer
 * receber) e volta com o que passar na maquininha. O acréscimo entra no preço
 * de um item (`repassarTaxaNoPreco`): sem linha separada na venda. Centavo que
 * sobra do arredondamento do preço vai no último pagamento repassado, para os
 * pagamentos continuarem fechando o total.
 */
export function repassarTaxas<P extends PagamentoInformado & { repassarTaxa?: boolean }>(entrada: {
  itens: readonly ItemVendaInformado[];
  desconto: DescontoInformado | null;
  pagamentos: readonly P[];
}): { itens: ItemVendaInformado[]; pagamentos: P[]; /** Quanto a mais o cliente paga. */ acrescimo: Centavos } {
  const itens = [...entrada.itens];
  let acrescimo = 0;
  let ultimo = -1;
  const pagamentos = entrada.pagamentos.map((p, n) => {
    if (!p.repassarTaxa || p.forma !== 'credito' || !p.taxaBps || p.valor <= 0) return p;
    const { bruto } = cobrarParaReceber(p.valor, p.taxaBps, p.parcelas ?? 1);
    acrescimo += bruto - p.valor;
    ultimo = n;
    return { ...p, valor: bruto };
  });
  if (acrescimo === 0) return { itens, pagamentos, acrescimo };
  const r = repassarTaxaNoPreco({ itens, desconto: entrada.desconto, acrescimo });
  pagamentos[ultimo] = { ...pagamentos[ultimo]!, valor: pagamentos[ultimo]!.valor + r.acrescimoReal - acrescimo };
  return {
    itens: itens.map((i) => (i.chave === r.chave ? { ...i, precoUnitario: r.precoUnitario } : i)),
    pagamentos, acrescimo: r.acrescimoReal,
  };
}
