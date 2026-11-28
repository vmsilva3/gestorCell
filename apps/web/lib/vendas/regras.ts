// PDV: carrinho da tela → venda conferida → corpo da registrar_venda. Puro.
// As contas são do core (calcularVenda); aqui entram preço, garantia e taxa.
import {
  calcularVenda, conferirDesconto, ErroDominio, fimDaGarantia, taxaDaForma, vendaFechada,
  type Centavos, type DescontoInformado, type FormaPagamento, type PagamentoInformado, type PontosBase, type VendaCalculada,
} from '@gestorcell/core';

export interface LinhaCarrinho {
  tipo: 'aparelho' | 'produto';
  id: string;
  quantidade: number;
  /** Preço de cada unidade que a pessoa quer cobrar. */
  preco: Centavos;
}

export interface PagamentoCarrinho {
  forma: FormaPagamento;
  valor: Centavos;
  maquininhaId?: string;
  parcelas?: number;
}

export interface Carrinho {
  linhas: LinhaCarrinho[];
  desconto: DescontoInformado | null;
  pagamentos: PagamentoCarrinho[];
  clienteId: string | null;
  observacao: string;
}

/** O que o banco diz de cada item (nunca vem da tela). */
export interface ItemDoBanco {
  tipo: 'aparelho' | 'produto';
  id: string;
  descricao: string;
  precoTabela: Centavos | null;
  custo: Centavos;
  condicao: 'lacrado' | 'seminovo' | 'usado' | null;
}

export interface MaquininhaTaxas { id: string; debitoBps: PontosBase; creditoBps: PontosBase[] }

export interface ConfigVenda {
  descontoMaximoBps: PontosBase;
  garantiaDias: { lacrado: number; seminovo: number; usado: number; produto: number };
}

export interface Permissoes { editarPreco: boolean; descontoAcimaDoLimite: boolean }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê o carrinho que veio do navegador (JSON); tudo o que não fizer sentido é recusado. */
export function lerCarrinho(bruto: unknown): Carrinho {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  const inteiro = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) ? v : NaN);
  const linhas = (Array.isArray(o.linhas) ? o.linhas : []).slice(0, 100).map((l: unknown) => {
    const x = (l ?? {}) as Record<string, unknown>;
    const tipo = x.tipo === 'produto' ? 'produto' : 'aparelho';
    const id = typeof x.id === 'string' && UUID.test(x.id) ? x.id : '';
    if (!id) throw new ErroDominio('ITEM_INVALIDO', 'Um item da venda não foi reconhecido. Tire e adicione de novo.');
    return { tipo, id, quantidade: inteiro(x.quantidade), preco: inteiro(x.preco) } as LinhaCarrinho;
  });
  const formas = ['dinheiro', 'pix', 'debito', 'credito'];
  const pagamentos = (Array.isArray(o.pagamentos) ? o.pagamentos : []).slice(0, 10).map((p: unknown) => {
    const x = (p ?? {}) as Record<string, unknown>;
    if (typeof x.forma !== 'string' || !formas.includes(x.forma)) throw new ErroDominio('PAGAMENTO_INVALIDO', 'Forma de pagamento não reconhecida.');
    const pg: PagamentoCarrinho = { forma: x.forma as FormaPagamento, valor: inteiro(x.valor) };
    if (typeof x.maquininhaId === 'string' && UUID.test(x.maquininhaId)) pg.maquininhaId = x.maquininhaId;
    if (x.parcelas !== undefined) pg.parcelas = inteiro(x.parcelas);
    return pg;
  });
  const d = (o.desconto ?? null) as Record<string, unknown> | null;
  let desconto: DescontoInformado | null = null;
  if (d && d.tipo === 'valor' && inteiro(d.valor) > 0) desconto = { tipo: 'valor', valor: inteiro(d.valor) };
  if (d && d.tipo === 'percentual' && inteiro(d.bps) > 0) desconto = { tipo: 'percentual', bps: inteiro(d.bps) };
  const clienteId = typeof o.clienteId === 'string' && UUID.test(o.clienteId) ? o.clienteId : null;
  const observacao = typeof o.observacao === 'string' ? o.observacao.slice(0, 500) : '';
  return { linhas, desconto, pagamentos, clienteId, observacao };
}

/** Taxa do pagamento pela maquininha (débito ou parcela do crédito). */
export function taxaDoPagamento(p: PagamentoCarrinho, maquininhas: readonly MaquininhaTaxas[]): PontosBase | undefined {
  if (p.forma !== 'debito' && p.forma !== 'credito') return undefined;
  const m = maquininhas.find((x) => x.id === p.maquininhaId);
  if (!m) throw new ErroDominio('PAGAMENTO_SEM_TAXA', 'Escolha a maquininha do pagamento no cartão.');
  return taxaDaForma({ debitoBps: m.debitoBps, creditoBps: m.creditoBps }, p.forma, p.forma === 'credito' ? (p.parcelas ?? 1) : 1);
}

/** Último dia da garantia da loja; null quando a loja não dá garantia (0 dias). */
export function garantiaDoItem(item: ItemDoBanco, config: ConfigVenda, hoje: string): string | null {
  const dias = item.tipo === 'produto' ? config.garantiaDias.produto : config.garantiaDias[item.condicao ?? 'seminovo'];
  return dias > 0 ? fimDaGarantia(hoje, dias) : null;
}

export interface VendaMontada {
  calculada: VendaCalculada;
  corpo: Record<string, unknown>;
}

/**
 * Confere o carrinho com o que o banco diz (preço sem permissão de editar,
 * limite de desconto, taxas) e monta o corpo da registrar_venda.
 */
export function montarVenda(
  carrinho: Carrinho, itens: readonly ItemDoBanco[], maquininhas: readonly MaquininhaTaxas[], config: ConfigVenda,
  pode: Permissoes, hoje: string, ids: { lojaId: string; caixaId: string },
): VendaMontada {
  const vistos = new Set<string>();
  const comBanco = carrinho.linhas.map((l) => {
    const item = itens.find((i) => i.tipo === l.tipo && i.id === l.id);
    if (!item) throw new ErroDominio('ITEM_INDISPONIVEL', 'Um item da venda não está mais disponível. Tire e busque de novo.');
    const chave = `${l.tipo}:${l.id}`;
    if (l.tipo === 'aparelho' && vistos.has(chave)) throw new ErroDominio('ITEM_REPETIDO', `${item.descricao} está duas vezes na venda.`);
    vistos.add(chave);
    if (l.tipo === 'aparelho' && l.quantidade !== 1) throw new ErroDominio('QUANTIDADE_INVALIDA', 'Aparelho vai na venda uma vez só.');
    if (!pode.editarPreco) {
      if (item.precoTabela === null) throw new ErroDominio('SEM_PRECO', `${item.descricao} está sem preço. Peça a quem pode definir o preço.`);
      if (l.preco !== item.precoTabela) throw new ErroDominio('PRECO_SEM_PERMISSAO', 'Seu perfil não pode mudar o preço na venda.');
    }
    return { l, item };
  });

  // a maquininha viaja junto pelo cálculo (calcularVenda preserva os campos de cada pagamento)
  const pagamentos: (PagamentoInformado & { maquininhaId?: string })[] = carrinho.pagamentos.map((p) => {
    const taxaBps = taxaDoPagamento(p, maquininhas);
    return {
      forma: p.forma, valor: p.valor,
      ...(p.forma === 'credito' ? { parcelas: p.parcelas ?? 1 } : {}),
      ...(taxaBps !== undefined ? { taxaBps } : {}),
      ...(p.maquininhaId && (p.forma === 'debito' || p.forma === 'credito') ? { maquininhaId: p.maquininhaId } : {}),
    };
  });
  const calculada = calcularVenda({
    itens: comBanco.map(({ l, item }) => ({ chave: `${l.tipo}:${l.id}`, quantidade: l.quantidade, precoUnitario: l.preco, custoUnitario: item.custo })),
    desconto: carrinho.desconto,
    pagamentos,
  });
  conferirDesconto(calculada.descontoBps, config.descontoMaximoBps, pode.descontoAcimaDoLimite);
  if (!vendaFechada(calculada)) {
    throw new ErroDominio('PAGAMENTO_INCOMPLETO', 'Os pagamentos não fecham o total da venda.');
  }
  const pagamentosCorpo = calculada.pagamentos.map((p) => ({
    forma: p.forma, valor: p.valor,
    ...(p.parcelas ? { parcelas: p.parcelas } : {}),
    ...(p.forma === 'debito' || p.forma === 'credito'
      ? { maquininha_id: (p as typeof p & { maquininhaId?: string }).maquininhaId, taxa_bps: p.taxaBps, taxa: p.taxa } : {}),
  }));
  const corpo = {
    loja_id: ids.lojaId,
    caixa_id: ids.caixaId,
    ...(carrinho.clienteId ? { cliente_id: carrinho.clienteId } : {}),
    ...(carrinho.observacao.trim() ? { observacao: carrinho.observacao.trim() } : {}),
    subtotal: calculada.subtotal,
    desconto: calculada.desconto,
    total: calculada.total,
    itens: calculada.itens.map((i, n) => {
      const { l, item } = comBanco[n]!;
      const fim = garantiaDoItem(item, config, hoje);
      return {
        [l.tipo === 'aparelho' ? 'item_id' : 'produto_id']: l.id,
        quantidade: i.quantidade,
        preco_unitario: i.precoUnitario,
        desconto: i.desconto,
        total: i.total,
        ...(fim ? { garantia_fim: fim } : {}),
      };
    }),
    pagamentos: pagamentosCorpo,
  };
  return { calculada, corpo };
}
