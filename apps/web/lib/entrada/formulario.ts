// Formulário da Entrada de aparelhos: o que vem do navegador (texto) vira
// uma EntradaInformada do core, com cada problema apontado no campo certo.
// O cálculo (rateio, dólar, preço sugerido, IMEIs) é do core: calcularEntrada.
import {
  checklistPadrao, CONDICOES, MARGENS_ALVO_PADRAO, obrigatorioFaltando, EntradaInvalida, calcularEntrada, lerChecklist, lerCpf, lerReais, ErroDominio,
  type Checklist, type ItemChecklist, type MargensAlvo, type Condicao, type FormaCompra, type EntradaCalculada, type ItemEntradaInformado, type ProblemaLinha,
} from '@gestorcell/core';

export interface LinhaFormulario {
  modeloId: string;
  imei: string;
  serial: string;
  condicao: string;
  bateria: string;
  custo: string;
  preco: string;
  /** Só na compra de cliente: checklist da avaliação (mesmo da troca). */
  checklist?: Partial<Record<string, boolean>>;
  /** Só na tela: veio do "Adicionar igual" e nada do que foi repetido mudou. */
  repetido?: boolean;
}

/** Campos de texto da linha do aparelho. */
export type CampoLinha = Exclude<keyof LinhaFormulario, 'checklist' | 'repetido'>;

export interface DadosFormulario {
  tipo: string;
  fornecedorId: string;
  fornecedorNovo: string;
  data: string;
  moeda: string;
  cotacao: string;
  custosExtras: string;
  margem: string;
  statusInicial: string;
  /** Compra de fornecedor: 'agora' (sai de uma conta da loja) ou 'prazo' (fica em Contas a pagar). */
  pagamento: string;
  /** Pago agora: conta (caixa ou banco) de onde o dinheiro saiu. */
  contaPagamento?: string;
  vencimento: string;
  observacao: string;
  /** 'sim': aceita aparelho sem IMEI nem série (IMEI pendente, informado na venda). */
  imeiPendente?: string;
  /** Compra de cliente: quem vende, o CPF (vai no termo) e como a loja paga (dinheiro ou Pix, pelo caixa). */
  clienteId?: string;
  clienteCpf?: string;
  formaCompra?: string;
  itens: LinhaFormulario[];
}

export type TipoEntrada = 'compra' | 'ajuste' | 'cliente';

export interface EntradaPronta {
  tipo: TipoEntrada;
  fornecedor: { id: string } | { novo: string } | null;
  data: string;
  statusInicial: 'disponivel' | 'em_revisao';
  /** Paga agora: `pagoEm` e `contaId` preenchidos (a baixa sai dessa conta); a prazo: os dois nulos. */
  pagamento: { vencimento: string; pagoEm: string | null; contaId: string | null } | null;
  observacao: string | null;
  /** Só na compra de cliente; checklists na ordem dos itens. */
  cliente: { id: string; cpf: string; forma: FormaCompra; checklists: Checklist[]; itens: ItemChecklist[] } | null;
  calculada: EntradaCalculada;
}

/** Quando falta algo, `calculada` ainda traz a conta (se os aparelhos deram), para o resumo da tela. */
export type Resultado = { ok: true; entrada: EntradaPronta } | { ok: false; problemas: ProblemaLinha[]; calculada?: EntradaCalculada };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

function dataValida(s: string): boolean {
  if (!DATA.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** "5,4321" → 54321 (reais por dólar com 4 casas, em inteiro). */
export function lerCotacao(texto: string): number | null {
  const m = /^(\d{1,3}),(\d{1,4})$|^(\d{1,3})$/.exec(texto.trim().replace('.', ','));
  if (!m) return null;
  const inteiro = Number(m[1] ?? m[3]);
  const casas = (m[2] ?? '').padEnd(4, '0');
  const v = inteiro * 10_000 + Number(casas);
  return v > 0 ? v : null;
}

/** "22" ou "22,5" → pontos-base (2200, 2250). Margem de 0% a 90%. */
export function lerMargem(texto: string): number | null {
  const m = /^(\d{1,2})(?:,(\d{1,2}))?$/.exec(texto.trim().replace('%', '').replace('.', ','));
  if (!m) return null;
  const bps = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return bps <= 9000 ? bps : null;
}

function lerDinheiro(texto: string, linha: number, campo: string, problemas: ProblemaLinha[], obrigatorio: boolean): number | undefined {
  if (!texto.trim()) {
    if (obrigatorio) problemas.push({ linha, campo, codigo: 'VALOR_VAZIO', mensagem: 'Informe o valor.' });
    return undefined;
  }
  try {
    const v = lerReais(texto);
    if (v < 0) {
      problemas.push({ linha, campo, codigo: 'VALOR_NEGATIVO', mensagem: 'O valor não pode ser negativo.' });
      return undefined;
    }
    return v;
  } catch (e) {
    if (!(e instanceof ErroDominio)) throw e;
    problemas.push({ linha, campo, codigo: e.codigo, mensagem: e.message });
    return undefined;
  }
}

/**
 * IMEIs colados ou bipados viram lista sem repetidos. Separa por linha,
 * vírgula ou ponto e vírgula; espaços dentro de um IMEI (formato da
 * etiqueta, "35 693803 564380 9") são ignorados. Uma linha com vários IMEIs
 * só separados por espaço é dividida de 15 em 15 dígitos.
 */
export function separarImeis(texto: string): string[] {
  const vistos = new Set<string>();
  for (const parte of texto.split(/[\n\r,;]+/)) {
    const so = parte.replace(/\D/g, '');
    if (!so) continue;
    if (so.length > 15 && so.length % 15 === 0) {
      for (let i = 0; i < so.length; i += 15) vistos.add(so.slice(i, i + 15));
    } else {
      vistos.add(so);
    }
  }
  return [...vistos];
}

/** O que vem das Configurações da loja: checklist da compra de usado e margens-alvo. */
export interface ConfigEntrada { itensTroca: ItemChecklist[]; margens: MargensAlvo }
export const CONFIG_ENTRADA_PADRAO: ConfigEntrada = { itensTroca: checklistPadrao('troca'), margens: MARGENS_ALVO_PADRAO };

export function montarEntrada(d: DadosFormulario, hoje: string, config: ConfigEntrada = CONFIG_ENTRADA_PADRAO): Resultado {
  const problemas: ProblemaLinha[] = [];
  const geral = (campo: string, codigo: string, mensagem: string) => problemas.push({ linha: 0, campo, codigo, mensagem });

  const tipo: TipoEntrada | null = d.tipo === 'compra' || d.tipo === 'ajuste' || d.tipo === 'cliente' ? d.tipo : null;
  if (!tipo) geral('tipo', 'TIPO_INVALIDO', 'Escolha de onde vêm os aparelhos.');
  const doCliente = tipo === 'cliente';

  let cliente: EntradaPronta['cliente'] = null;
  if (doCliente) {
    const id = d.clienteId ?? '';
    if (!UUID.test(id)) geral('cliente', 'SEM_CLIENTE', 'Escolha ou cadastre quem está vendendo o aparelho.');
    let cpf = '';
    try {
      cpf = lerCpf(d.clienteCpf ?? '');
    } catch {
      geral('clienteCpf', 'CPF_INVALIDO', (d.clienteCpf ?? '').trim() ? 'Confira o CPF: os números não batem.' : 'Informe o CPF de quem vende: ele vai no termo.');
    }
    const forma = d.formaCompra === 'pix' || d.formaCompra === 'dinheiro' ? d.formaCompra : null;
    if (!forma) geral('formaCompra', 'COMPRA_FORMA', 'Escolha como a loja paga o cliente: dinheiro ou Pix.');
    const itens = config.itensTroca.filter((i) => i.ativo);
    const checklists = d.itens.map((l) => lerChecklist(l.checklist ?? {}, itens));
    checklists.forEach((c, i) => {
      const falta = obrigatorioFaltando(c, itens);
      if (falta) problemas.push({ linha: i + 1, campo: 'checklist', codigo: 'COMPRA_BLOQUEADA', mensagem: `Sem "${falta.rotulo}" a loja não compra o aparelho.` });
    });
    if (UUID.test(id) && cpf && forma) cliente = { id, cpf, forma, checklists, itens };
  }

  let fornecedor: EntradaPronta['fornecedor'] = null;
  if (tipo === 'compra') {
    const novo = d.fornecedorNovo.replace(/\s+/g, ' ').trim();
    if (d.fornecedorId && UUID.test(d.fornecedorId)) fornecedor = { id: d.fornecedorId };
    else if (novo.length >= 2 && novo.length <= 160) fornecedor = { novo };
    else geral('fornecedor', 'SEM_FORNECEDOR', 'Escolha o fornecedor ou digite o nome de um novo.');
  }

  // compra de cliente: o dinheiro sai do caixa hoje, então a entrada é de hoje
  if (doCliente) d = { ...d, data: hoje };
  if (!dataValida(d.data)) geral('data', 'DATA_INVALIDA', 'Informe a data da entrada.');
  else if (d.data > hoje) geral('data', 'DATA_FUTURA', 'A data da entrada não pode ser depois de hoje.');

  const moeda = d.moeda === 'USD' && !doCliente ? 'USD' : 'BRL';
  const cotacao4 = moeda === 'USD' ? lerCotacao(d.cotacao) : null;
  if (moeda === 'USD' && cotacao4 === null) geral('cotacao', 'COTACAO_INVALIDA', 'Informe a cotação do dólar, como 5,4321.');

  const custosExtras = doCliente ? 0 : lerDinheiro(d.custosExtras, 0, 'custosExtras', problemas, false) ?? 0;
  const margemAlvo = d.margem.trim() ? lerMargem(d.margem) : null;
  if (d.margem.trim() && margemAlvo === null) geral('margem', 'MARGEM_INVALIDA', 'A margem vai de 0 a 90%, como 22 ou 22,5.');

  const statusInicial = d.statusInicial === 'em_revisao' ? 'em_revisao' : 'disponivel';

  let pagamento: EntradaPronta['pagamento'] = null;
  if (tipo === 'compra') {
    if (d.pagamento === 'prazo') {
      if (!dataValida(d.vencimento)) geral('vencimento', 'VENCIMENTO_INVALIDO', 'Informe o vencimento da conta a pagar.');
      else pagamento = { vencimento: d.vencimento, pagoEm: null, contaId: null };
    } else if (d.pagamento === 'agora') {
      const contaId = d.contaPagamento ?? '';
      if (!UUID.test(contaId)) geral('contaPagamento', 'SEM_CONTA', 'Escolha de qual conta o dinheiro saiu.');
      else if (dataValida(d.data)) pagamento = { vencimento: d.data, pagoEm: d.data, contaId };
    } else {
      geral('pagamento', 'SEM_PAGAMENTO', 'Diga se já pagou o fornecedor ou se é a prazo.');
    }
  }

  const itens: ItemEntradaInformado[] = d.itens.map((l, i) => {
    const linha = i + 1;
    const condicao = (CONDICOES as readonly string[]).includes(l.condicao) ? (l.condicao as Condicao) : 'seminovo';
    const bateriaTexto = l.bateria.replace('%', '').trim();
    const bateria = bateriaTexto ? Number(bateriaTexto) : undefined;
    // em dólar o custo digitado é em dólar; lerReais devolve centavos da moeda digitada
    const custo = lerDinheiro(l.custo, linha, 'custo', problemas, true);
    const preco = lerDinheiro(l.preco, linha, 'precoVenda', problemas, false);
    return {
      modeloId: l.modeloId.trim(),
      ...(l.imei.trim() ? { imei1: l.imei } : {}),
      ...(l.serial.trim() ? { serial: l.serial } : {}),
      condicao,
      ...(bateria !== undefined ? { bateria } : {}),
      custo: custo ?? 0,
      ...(preco !== undefined ? { precoVenda: preco } : {}),
    };
  });

  let calculada: EntradaCalculada | null = null;
  try {
    calculada = calcularEntrada({
      moeda,
      ...(cotacao4 !== null ? { cotacao4 } : {}),
      custosExtras,
      ...(margemAlvo !== null ? { margemAlvo } : {}),
      margemPorCondicao: { lacrado: config.margens.lacrado, seminovo: config.margens.seminovo, usado: config.margens.usado },
      aceitarSemIdentificacao: d.imeiPendente === 'sim',
      itens,
    });
  } catch (e) {
    if (!(e instanceof EntradaInvalida)) throw e;
    // problemas de custo já apontados por lerDinheiro não se repetem
    for (const p of e.problemas) {
      if (!problemas.some((q) => q.linha === p.linha && q.campo === p.campo)) problemas.push(p);
    }
  }

  if (problemas.length > 0 || !calculada || !tipo) return { ok: false, problemas, ...(calculada ? { calculada } : {}) };
  return {
    ok: true,
    entrada: {
      tipo, fornecedor, data: d.data, statusInicial, pagamento,
      observacao: d.observacao.trim().slice(0, 500) || null,
      cliente,
      calculada,
    },
  };
}

/** Corpo da função registrar_entrada do banco. A conta nasce em aberto; a paga agora é baixada em seguida (salvarEntrada). */
export function paraRegistrarEntrada(e: EntradaPronta, lojaId: string, fornecedorId: string | null) {
  return {
    loja_id: lojaId,
    tipo: e.tipo,
    ...(fornecedorId ? { fornecedor_id: fornecedorId } : {}),
    data: e.data,
    custos_extras: e.calculada.custosExtras,
    total: e.calculada.total,
    status_inicial: e.statusInicial,
    ...(e.observacao ? { observacao: e.observacao } : {}),
    ...(e.pagamento ? { pagamento: { vencimento: e.pagamento.vencimento } } : {}),
    itens: e.calculada.itens.map((i) => ({
      modelo_id: i.modeloId,
      imei1: i.imei1,
      imei2: i.imei2,
      serial: i.serial,
      condicao: i.condicao,
      bateria: i.bateria,
      custo: i.custo,
      custo_extra: i.custoExtra,
      preco: i.precoVenda,
    })),
  };
}

/** Corpo da função registrar_compra_cliente do banco (compra de aparelho usado de um cliente). */
export function paraCompraCliente(e: EntradaPronta, lojaId: string) {
  if (!e.cliente) throw new Error('compra de cliente sem cliente');
  const { checklists } = e.cliente;
  return {
    loja_id: lojaId,
    cliente_id: e.cliente.id,
    cpf: e.cliente.cpf,
    forma: e.cliente.forma,
    data: e.data,
    total: e.calculada.total,
    status_inicial: e.statusInicial,
    ...(e.observacao ? { observacao: e.observacao } : {}),
    itens: e.calculada.itens.map((i, n) => ({
      modelo_id: i.modeloId, imei1: i.imei1, imei2: i.imei2, serial: i.serial,
      condicao: i.condicao, bateria: i.bateria, custo: i.custo, preco: i.precoVenda, checklist: checklists[n],
    })),
  };
}
