// PDV: carrinho da tela → venda conferida → corpo da registrar_venda. Puro.
// As contas são do core (calcularVenda); aqui entram preço, garantia e taxa.
import {
  calcularVenda, conferirDesconto, conferirTroca, ErroDominio, exigirImei, fimDaGarantia, lerChecklist, lerCpf, lerCustosVenda, normalizarSerial,
  formatarReais, repassarTaxas, somarCustosVenda, taxaDaForma, vendaFechada, type Checklist, type CustoVenda, type ItemChecklist,
  type Centavos, type DescontoInformado, type FormaPagamento, type PagamentoInformado, type PontosBase, type VendaCalculada,
} from '@gestorcell/core';

export interface LinhaCarrinho {
  tipo: 'aparelho' | 'produto';
  id: string;
  quantidade: number;
  /** Preço de cada unidade que a pessoa quer cobrar. */
  preco: Centavos;
}

export type FormaPdv = FormaPagamento | 'crediario';

export interface PagamentoCarrinho {
  forma: FormaPdv;
  valor: Centavos;
  maquininhaId?: string;
  parcelas?: number;
  /** Crédito com a taxa paga pelo cliente: `valor` é a parte do preço; o acréscimo é calculado aqui no servidor. */
  repassarTaxa?: boolean;
  /** Com `repassarTaxa`: o que a tela mandou passar na maquininha, para conferir. */
  cobrado?: Centavos;
  /** Crediário: primeiro vencimento (AAAA-MM-DD). */
  vencimento?: string;
}

/** Aparelho do cliente que entra como parte do pagamento. */
export interface TrocaCarrinho {
  modeloId: string;
  imei: string | null;
  serial: string | null;
  condicao: 'lacrado' | 'seminovo' | 'usado';
  bateria: number | null;
  valor: Centavos;
  checklist: Checklist;
  observacao: string;
}

export interface Carrinho {
  linhas: LinhaCarrinho[];
  desconto: DescontoInformado | null;
  pagamentos: PagamentoCarrinho[];
  trocas: TrocaCarrinho[];
  clienteId: string | null;
  /** CPF do cliente para o termo da troca (opcional). */
  cpfCliente: string | null;
  observacao: string;
  /** Brinde e frete que a loja paga: baixam o lucro, não o total. */
  custos?: CustoVenda[];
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

export interface Permissoes {
  editarPreco: boolean;
  descontoAcimaDoLimite: boolean;
  /** Ver custo e lucro: quem pode lançar custos da venda. */
  verLucro?: boolean;
  /** Lançar contas: ligar o custo a uma conta a pagar ou criar uma. */
  lancarContas?: boolean;
}

const mesmoCusto = (a: CustoVenda, b: CustoVenda) => a.tipo === b.tipo && a.descricao === b.descricao && a.valor === b.valor && a.conta === b.conta && a.lancamentoId === b.lancamentoId;

/**
 * Custos que valem para a venda. `guardados`: os da venda em espera ou do
 * orçamento, já conferidos quando foram guardados. Quem não vê custo e lucro
 * não recebe os custos na tela: valem os guardados, sem perder nenhum.
 */
export function custosDoCarrinho(daTela: readonly CustoVenda[], guardados: readonly CustoVenda[], pode: Permissoes): CustoVenda[] {
  if (!pode.verLucro) {
    if (daTela.length > 0) throw new ErroDominio('CUSTO_SEM_PERMISSAO', 'Seu perfil não pode lançar custos na venda.');
    return [...guardados];
  }
  if (!pode.lancarContas && daTela.some((c) => c.conta !== 'nenhuma' && !guardados.some((g) => mesmoCusto(g, c)))) {
    throw new ErroDominio('CUSTO_SEM_PERMISSAO', 'Seu perfil não lança contas a pagar. Use "Sem conta" ou peça a quem cuida do financeiro.');
  }
  return [...daTela];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê o carrinho que veio do navegador (JSON); tudo o que não fizer sentido é recusado. */
/** `itensTroca`: o checklist da troca da loja (Configurações). */
export function lerCarrinho(bruto: unknown, itensTroca: readonly ItemChecklist[]): Carrinho {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  const inteiro = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) ? v : NaN);
  const linhas = (Array.isArray(o.linhas) ? o.linhas : []).slice(0, 100).map((l: unknown) => {
    const x = (l ?? {}) as Record<string, unknown>;
    const tipo = x.tipo === 'produto' ? 'produto' : 'aparelho';
    const id = typeof x.id === 'string' && UUID.test(x.id) ? x.id : '';
    if (!id) throw new ErroDominio('ITEM_INVALIDO', 'Um item da venda não foi reconhecido. Tire e adicione de novo.');
    return { tipo, id, quantidade: inteiro(x.quantidade), preco: inteiro(x.preco) } as LinhaCarrinho;
  });
  const formas = ['dinheiro', 'pix', 'debito', 'credito', 'crediario'];
  const pagamentos = (Array.isArray(o.pagamentos) ? o.pagamentos : []).slice(0, 10).map((p: unknown) => {
    const x = (p ?? {}) as Record<string, unknown>;
    if (typeof x.forma !== 'string' || !formas.includes(x.forma)) throw new ErroDominio('PAGAMENTO_INVALIDO', 'Forma de pagamento não reconhecida.');
    const pg: PagamentoCarrinho = { forma: x.forma as FormaPdv, valor: inteiro(x.valor) };
    if (typeof x.vencimento === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.vencimento)) pg.vencimento = x.vencimento;
    if (typeof x.maquininhaId === 'string' && UUID.test(x.maquininhaId)) pg.maquininhaId = x.maquininhaId;
    if (x.parcelas !== undefined) pg.parcelas = inteiro(x.parcelas);
    if (pg.forma === 'credito' && x.repassarTaxa === true) { pg.repassarTaxa = true; pg.cobrado = inteiro(x.cobrado); }
    return pg;
  });
  const d = (o.desconto ?? null) as Record<string, unknown> | null;
  let desconto: DescontoInformado | null = null;
  if (d && d.tipo === 'valor' && inteiro(d.valor) > 0) desconto = { tipo: 'valor', valor: inteiro(d.valor) };
  if (d && d.tipo === 'percentual' && inteiro(d.bps) > 0) desconto = { tipo: 'percentual', bps: inteiro(d.bps) };
  const clienteId = typeof o.clienteId === 'string' && UUID.test(o.clienteId) ? o.clienteId : null;
  const observacao = typeof o.observacao === 'string' ? o.observacao.slice(0, 500) : '';
  const trocas = (Array.isArray(o.trocas) ? o.trocas : []).slice(0, 5).map((t: unknown) => lerTroca(t, itensTroca));
  const cpfTexto = typeof o.cpfCliente === 'string' ? o.cpfCliente.trim() : '';
  const cpfCliente = cpfTexto ? lerCpf(cpfTexto) : null;
  return { linhas, desconto, pagamentos, trocas, clienteId, cpfCliente, observacao, custos: lerCustosVenda(o.custos) };
}

/** Uma troca vinda da tela: modelo do catálogo, IMEI válido (ou série), condição, bateria, valor e checklist. */
export function lerTroca(bruto: unknown, itens: readonly ItemChecklist[]): TrocaCarrinho {
  const x = (bruto ?? {}) as Record<string, unknown>;
  const modeloId = typeof x.modeloId === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.modeloId) ? x.modeloId : '';
  if (!modeloId) throw new ErroDominio('TROCA_SEM_MODELO', 'Escolha o modelo do aparelho da troca na lista do catálogo.');
  const imeiTexto = typeof x.imei === 'string' ? x.imei.trim() : '';
  const serialTexto = typeof x.serial === 'string' ? x.serial.trim() : '';
  let imei: string | null = null;
  let serial: string | null = null;
  if (imeiTexto) imei = exigirImei(imeiTexto);
  else if (serialTexto) {
    serial = normalizarSerial(serialTexto);
    if (!/^[A-Z0-9]{6,20}$/.test(serial)) throw new ErroDominio('SERIAL_INVALIDO', 'O número de série tem de 6 a 20 letras e números.');
  } else throw new ErroDominio('TROCA_SEM_IDENTIFICACAO', 'Informe o IMEI (ou o número de série) do aparelho da troca.');
  const condicao = x.condicao === 'lacrado' || x.condicao === 'seminovo' ? x.condicao : 'usado';
  const bateria = typeof x.bateria === 'number' && Number.isInteger(x.bateria) && x.bateria >= 0 && x.bateria <= 100 ? x.bateria : null;
  const valor = typeof x.valor === 'number' && Number.isSafeInteger(x.valor) ? x.valor : 0;
  const ativos = itens.filter((i) => i.ativo);
  const checklist = lerChecklist(x.checklist, ativos);
  conferirTroca({ valor, checklist, itens: ativos });
  const observacao = typeof x.observacao === 'string' ? x.observacao.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  return { modeloId, imei, serial, condicao, bateria, valor, checklist, observacao };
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
  if (carrinho.pagamentos.some((p) => p.forma === 'crediario')) {
    if (!carrinho.clienteId) throw new ErroDominio('CREDIARIO_SEM_CLIENTE', 'Escolha o cliente do crediário.');
    if (carrinho.pagamentos.some((p) => p.forma === 'crediario' && !p.vencimento)) throw new ErroDominio('CREDIARIO_VENCIMENTO', 'Informe o primeiro vencimento do crediário.');
  }
  const pagamentos: (PagamentoInformado & { maquininhaId?: string; vencimento?: string; repassarTaxa?: boolean })[] = carrinho.pagamentos.map((p) => {
    const taxaBps = taxaDoPagamento(p, maquininhas);
    return {
      forma: p.forma, valor: p.valor,
      ...(p.forma === 'credito' || p.forma === 'crediario' ? { parcelas: p.parcelas ?? 1 } : {}),
      ...(p.forma === 'crediario' && p.vencimento ? { vencimento: p.vencimento } : {}),
      ...(taxaBps !== undefined ? { taxaBps } : {}),
      ...(p.maquininhaId && (p.forma === 'debito' || p.forma === 'credito') ? { maquininhaId: p.maquininhaId } : {}),
      ...(p.repassarTaxa ? { repassarTaxa: true } : {}),
    };
  });
  if (carrinho.trocas.length > 0 && !carrinho.clienteId) {
    throw new ErroDominio('TROCA_SEM_CLIENTE', 'Escolha ou cadastre o cliente: a troca precisa do nome dele no termo.');
  }
  const informados = comBanco.map(({ l, item }) => ({ chave: `${l.tipo}:${l.id}`, quantidade: l.quantidade, precoUnitario: l.preco, custoUnitario: item.custo }));
  // limite de desconto sobre o preço sem a taxa repassada, para o repasse não abrir espaço para mais desconto
  const semTaxa = calcularVenda({ itens: informados, desconto: carrinho.desconto, pagamentos: [] });
  const repasse = repassarTaxas({ itens: informados, desconto: carrinho.desconto, pagamentos });
  carrinho.pagamentos.forEach((p, n) => {
    const valor = repasse.pagamentos[n]!.valor;
    if (p.repassarTaxa && p.cobrado !== valor) {
      throw new ErroDominio('TAXA_MUDOU', `A taxa da maquininha mudou: agora são ${formatarReais(valor)} no crédito. Confira com o cliente e finalize de novo.`);
    }
  });
  const calculada = calcularVenda({
    itens: repasse.itens,
    desconto: carrinho.desconto,
    pagamentos: [...carrinho.trocas.map((t) => ({ forma: 'troca' as const, valor: t.valor })), ...repasse.pagamentos],
    custosDaVenda: somarCustosVenda(carrinho.custos ?? []),
  });
  conferirDesconto(semTaxa.descontoBps, config.descontoMaximoBps, pode.descontoAcimaDoLimite);
  if (!vendaFechada(calculada)) {
    throw new ErroDominio('PAGAMENTO_INCOMPLETO', 'Os pagamentos não fecham o total da venda.');
  }
  const pagamentosCorpo = calculada.pagamentos.filter((p) => p.forma !== 'troca').map((p) => ({
    forma: p.forma, valor: p.valor,
    ...(p.parcelas ? { parcelas: p.parcelas } : {}),
    ...(p.forma === 'crediario' ? { vencimento: (p as typeof p & { vencimento?: string }).vencimento } : {}),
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
    ...(carrinho.trocas.length > 0 ? {
      trocas: carrinho.trocas.map((t) => ({
        modelo_id: t.modeloId,
        ...(t.imei ? { imei1: t.imei } : { serial: t.serial }),
        condicao: t.condicao,
        ...(t.bateria !== null ? { bateria: t.bateria } : {}),
        valor: t.valor,
        checklist: t.checklist,
        ...(t.observacao ? { observacao: t.observacao } : {}),
      })),
    } : {}),
  };
  return { calculada, corpo };
}
