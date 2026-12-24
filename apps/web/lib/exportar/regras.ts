// Exportar todos os dados da loja (B4): uma planilha CSV por assunto, dentro
// de um .zip. Regras puras: recebem as linhas já lidas do banco (datas já em
// texto no fuso de Brasília) e devolvem cabeçalho e linhas de cada planilha.
// Dinheiro sai em reais com vírgula (coluna com "(R$)" no nome), como o
// "Exportar para o contador". Fotos ficam de fora (decisão do dono do produto)
// e a senha do aparelho guardada na OS nunca entra.
import {
  formatarCnpj, formatarCpf, formatarWhatsapp, gerarCsv, ROTULO_CATEGORIA, ROTULO_CUSTO_VENDA, ROTULO_FORMA_VENDA, ROTULO_MOVIMENTO_CAIXA,
  ROTULO_NATUREZA, ROTULO_STATUS, ROTULO_STATUS_OS, ROTULO_TIPO_LANCAMENTO, pode, type ValorCsv,
} from '@gestorcell/core';

/**
 * O arquivo leva tudo, com custo, lucro e faturamento: além de "Exportar
 * dados", pede "Ver faturamento da loja" e "Ver custo e lucro" (o Dono tem
 * as três por padrão).
 */
export function podeExportarTudo(permissoes: readonly string[]): boolean {
  return pode(permissoes, 'dados.exportar') && pode(permissoes, 'dados.faturamento') && pode(permissoes, 'dados.custo_lucro');
}

export interface ClienteExp {
  nome: string; ehCliente: boolean; ehFornecedor: boolean; ehFornecedorConta: boolean; tipoPessoa: string; documento: string | null; whatsapp: string | null;
  email: string | null; endereco: string | null; aniversario: string | null; origem: string | null; indicadoPor: string | null;
  limiteCrediario: number | null; observacao: string | null; exemplo: boolean; criadoEm: string;
}
export interface AparelhoExp {
  marca: string | null; modelo: string | null; capacidadeGb: number | null; cor: string | null; imei1: string | null; imei2: string | null;
  serial: string | null; condicao: string; bateria: number | null; status: string; custo: number; custoExtra: number; preco: number | null;
  garantiaFim: string | null; etiquetas: string[] | null; marcadores: string[] | null; observacao: string | null; entradaNumero: number | null;
  fotos: number; exemplo: boolean; criadoEm: string;
}
export interface ProdutoExp {
  nome: string; categoria: string; grupo: string | null; codigoBarras: string | null; preco: number | null; custoMedio: number;
  quantidade: number; estoqueMinimo: number; ativo: boolean; exemplo: boolean;
}
export interface ServicoExp { nome: string; preco: number | null; ativo: boolean }
export interface VendaExp {
  numero: number; data: string; status: string; cliente: string | null; documentoCliente: string | null; vendedor: string | null;
  subtotal: number; desconto: number; troca: number; total: number; taxas: number; custo: number; observacao: string | null;
  canceladaEm: string | null; motivoCancelamento: string | null;
}
export interface ItemVendaExp {
  venda: number; descricao: string; imei: string | null; quantidade: number; precoUnitario: number; desconto: number; total: number;
  custoUnitario: number; garantiaFim: string | null;
}
export interface CustoVendaExp { venda: number; tipo: string; descricao: string; valor: number; conta: string | null; data: string }
export interface PagamentoExp {
  venda: number; forma: string; valor: number; parcelas: number | null; maquininha: string | null; taxa: number; liquido: number; previsao: string | null;
}
export interface DevolucaoExp { venda: number; data: string; motivo: string; forma: string; valor: number }
export interface OsExp {
  numero: number; abertura: string; tipo: string; status: string; cliente: string | null; documentoCliente: string | null; aparelho: string | null;
  imei: string | null; serial: string | null; defeitos: string[] | null; relato: string | null; acessorios: string | null; tecnico: string | null;
  previsao: string | null; orcamentoTotal: number | null; orcamentoAprovadoEm: string | null; sinal: number | null; laudo: string | null;
  garantiaFim: string | null; entregueEm: string | null; venda: number | null; fotos: number;
}
export interface ItemOsExp { os: number; tipo: string; descricao: string; quantidade: number; precoUnitario: number }
export interface ContaExp {
  tipo: string; descricao: string; categoria: string | null; natureza: string | null; pessoa: string | null; valor: number; valorPago: number;
  vencimento: string; pagoEm: string | null; parcela: number | null; parcelas: number | null; crediario: boolean; canceladaEm: string | null;
  observacao: string | null; exemplo: boolean;
}
export interface CaixaExp {
  loja: string; status: string; abertoEm: string; abertoPor: string | null; fechadoEm: string | null; fechadoPor: string | null;
  diferenca: number | null; motivoDiferenca: string | null;
}
export interface MovimentoCaixaExp { data: string; tipo: string; forma: string; valor: number; descricao: string | null; usuario: string | null }
export interface MovimentoContaExp { data: string; conta: string; origem: string; valor: number; descricao: string }

export interface DadosExportacao {
  clientes: ClienteExp[]; aparelhos: AparelhoExp[]; produtos: ProdutoExp[]; servicos: ServicoExp[];
  vendas: VendaExp[]; itensVenda: ItemVendaExp[]; custosVenda: CustoVendaExp[]; pagamentos: PagamentoExp[]; devolucoes: DevolucaoExp[];
  os: OsExp[]; itensOs: ItemOsExp[]; contas: ContaExp[]; caixas: CaixaExp[]; movimentosCaixa: MovimentoCaixaExp[];
  movimentosConta: MovimentoContaExp[];
}

export interface Planilha { arquivo: string; titulo: string; cabecalho: readonly string[]; linhas: ValorCsv[][] }

const reais = (c: number | null): ValorCsv => (c === null ? null : { centavos: c });
const simOuVazio = (v: boolean): string | null => (v ? 'Sim' : null);
const lista = (v: readonly string[] | null): string | null => (v && v.length ? v.join(', ') : null);
const numero = (prefixo: string, n: number | null): string | null => (n === null ? null : `${prefixo} ${String(n).padStart(6, '0')}`);
const rotulo = (mapa: Readonly<Record<string, string>>, v: string): string => mapa[v] ?? v;

/** CPF (11 dígitos) ou CNPJ (14 caracteres) com a máscara; outro formato sai como está. */
export function documentoFormatado(d: string | null): string | null {
  if (!d) return null;
  if (/^\d{11}$/.test(d)) return formatarCpf(d);
  if (/^[0-9A-Z]{14}$/.test(d)) return formatarCnpj(d);
  return d;
}

const ROTULO_CONDICAO: Record<string, string> = { lacrado: 'Lacrado', seminovo: 'Seminovo', usado: 'Usado' };
const ROTULO_SITUACAO_VENDA: Record<string, string> = { concluida: 'Concluída', cancelada: 'Cancelada' };
const ROTULO_TIPO_OS: Record<string, string> = { nova: 'Nova', garantia: 'Garantia' };
const ROTULO_ITEM_OS: Record<string, string> = { servico: 'Serviço', peca: 'Peça' };
const ROTULO_CAIXA: Record<string, string> = { aberto: 'Aberto', fechado: 'Fechado' };
const ROTULO_ORIGEM_CONTA: Record<string, string> = { saldo_inicial: 'Saldo inicial', baixa: 'Conta paga ou recebida', transferencia: 'Transferência', caixa: 'Fechamento do caixa' };

function papel(c: ClienteExp): string {
  const papeis = [c.ehCliente ? 'Cliente' : null, c.ehFornecedor ? 'Fornecedor' : null, c.ehFornecedorConta ? 'Fornecedor de contas' : null]
    .filter((p): p is string => p !== null);
  return papeis.map((p, n) => (n ? p.toLowerCase() : p)).join(' e ');
}

export function planilhaClientes(cs: readonly ClienteExp[]): Planilha {
  return {
    arquivo: 'clientes-e-fornecedores.csv', titulo: 'Clientes e fornecedores',
    cabecalho: ['Nome', 'Cadastro', 'Pessoa', 'CPF ou CNPJ', 'WhatsApp', 'E-mail', 'Endereço', 'Aniversário', 'Como conheceu', 'Indicado por', 'Limite do crediário (R$)', 'Observação', 'Cadastrado em', 'Exemplo'],
    linhas: cs.map((c) => [
      c.nome, papel(c), c.tipoPessoa === 'PJ' ? 'Jurídica' : 'Física', documentoFormatado(c.documento), c.whatsapp ? formatarWhatsapp(c.whatsapp) : null,
      c.email, c.endereco, c.aniversario, c.origem, c.indicadoPor, reais(c.limiteCrediario), c.observacao, c.criadoEm, simOuVazio(c.exemplo),
    ]),
  };
}

export function planilhaAparelhos(as: readonly AparelhoExp[]): Planilha {
  return {
    arquivo: 'aparelhos.csv', titulo: 'Aparelhos (estoque, vendidos e baixados)',
    cabecalho: ['Marca', 'Modelo', 'Capacidade (GB)', 'Cor', 'IMEI 1', 'IMEI 2', 'Serial', 'Condição', 'Bateria (%)', 'Situação', 'Custo (R$)', 'Custo extra (R$)', 'Preço (R$)', 'Garantia até', 'Etiquetas', 'Marcadores', 'Observação', 'Entrada', 'Fotos no sistema', 'Cadastrado em', 'Exemplo'],
    linhas: as.map((a) => [
      a.marca, a.modelo, a.capacidadeGb, a.cor, a.imei1, a.imei2, a.serial, rotulo(ROTULO_CONDICAO, a.condicao), a.bateria, rotulo(ROTULO_STATUS, a.status),
      reais(a.custo), reais(a.custoExtra), reais(a.preco), a.garantiaFim, lista(a.etiquetas), lista(a.marcadores), a.observacao, numero('EN', a.entradaNumero),
      a.fotos, a.criadoEm, simOuVazio(a.exemplo),
    ]),
  };
}

export function planilhaProdutos(ps: readonly ProdutoExp[]): Planilha {
  return {
    arquivo: 'produtos.csv', titulo: 'Acessórios, peças e outros produtos',
    cabecalho: ['Nome', 'Tipo', 'Categoria', 'Código de barras', 'Preço (R$)', 'Custo médio (R$)', 'Quantidade', 'Estoque mínimo', 'Ativo', 'Exemplo'],
    linhas: ps.map((p) => [p.nome, rotulo(ROTULO_CATEGORIA, p.categoria), p.grupo, p.codigoBarras, reais(p.preco), reais(p.custoMedio), p.quantidade, p.estoqueMinimo, p.ativo ? 'Sim' : 'Não', simOuVazio(p.exemplo)]),
  };
}

export function planilhaServicos(ss: readonly ServicoExp[]): Planilha {
  return { arquivo: 'servicos.csv', titulo: 'Serviços e preços', cabecalho: ['Serviço', 'Preço (R$)', 'Ativo'], linhas: ss.map((s) => [s.nome, reais(s.preco), s.ativo ? 'Sim' : 'Não']) };
}

export function planilhaVendas(vs: readonly VendaExp[]): Planilha {
  return {
    arquivo: 'vendas.csv', titulo: 'Vendas',
    cabecalho: ['Venda', 'Data', 'Situação', 'Cliente', 'CPF ou CNPJ do cliente', 'Vendedor', 'Subtotal (R$)', 'Desconto (R$)', 'Troca recebida (R$)', 'Total (R$)', 'Taxas da maquininha (R$)', 'Custo da venda (R$)', 'Observação', 'Cancelada em', 'Motivo do cancelamento'],
    linhas: vs.map((v) => [
      numero('VD', v.numero), v.data, rotulo(ROTULO_SITUACAO_VENDA, v.status), v.cliente, documentoFormatado(v.documentoCliente), v.vendedor,
      reais(v.subtotal), reais(v.desconto), reais(v.troca), reais(v.total), reais(v.taxas), reais(v.custo), v.observacao, v.canceladaEm, v.motivoCancelamento,
    ]),
  };
}

export function planilhaItensVenda(is: readonly ItemVendaExp[]): Planilha {
  return {
    arquivo: 'vendas-itens.csv', titulo: 'Itens de cada venda',
    cabecalho: ['Venda', 'Item', 'IMEI ou serial', 'Quantidade', 'Preço unitário (R$)', 'Desconto (R$)', 'Total (R$)', 'Custo unitário (R$)', 'Garantia até'],
    linhas: is.map((i) => [numero('VD', i.venda), i.descricao, i.imei, i.quantidade, reais(i.precoUnitario), reais(i.desconto), reais(i.total), reais(i.custoUnitario), i.garantiaFim]),
  };
}

export function planilhaCustosVenda(cs: readonly CustoVendaExp[]): Planilha {
  return {
    arquivo: 'vendas-custos.csv', titulo: 'Brindes, fretes e outros custos de cada venda (já somados no custo da venda)',
    cabecalho: ['Venda', 'Tipo', 'Descrição', 'Valor (R$)', 'Conta a pagar', 'Lançado em'],
    linhas: cs.map((c) => [numero('VD', c.venda), rotulo(ROTULO_CUSTO_VENDA, c.tipo), c.descricao, reais(c.valor), c.conta, c.data]),
  };
}

export function planilhaPagamentos(ps: readonly PagamentoExp[]): Planilha {
  return {
    arquivo: 'vendas-pagamentos.csv', titulo: 'Pagamentos de cada venda',
    cabecalho: ['Venda', 'Forma', 'Valor (R$)', 'Parcelas', 'Maquininha', 'Taxa (R$)', 'Líquido (R$)', 'Previsão de cair na conta'],
    linhas: ps.map((p) => [numero('VD', p.venda), rotulo(ROTULO_FORMA_VENDA, p.forma), reais(p.valor), p.parcelas, p.maquininha, reais(p.taxa), reais(p.liquido), p.previsao]),
  };
}

export function planilhaDevolucoes(ds: readonly DevolucaoExp[]): Planilha {
  return {
    arquivo: 'vendas-devolucoes.csv', titulo: 'Devoluções',
    cabecalho: ['Venda', 'Data', 'Motivo', 'Reembolso em', 'Valor devolvido (R$)'],
    linhas: ds.map((d) => [numero('VD', d.venda), d.data, d.motivo, rotulo(ROTULO_FORMA_VENDA, d.forma), reais(d.valor)]),
  };
}

export function planilhaOs(os: readonly OsExp[]): Planilha {
  return {
    arquivo: 'ordens-de-servico.csv', titulo: 'Ordens de serviço',
    cabecalho: ['OS', 'Abertura', 'Tipo', 'Situação', 'Cliente', 'CPF ou CNPJ do cliente', 'Aparelho', 'IMEI', 'Serial', 'Defeitos', 'Relato do cliente', 'Acessórios deixados', 'Técnico', 'Previsão', 'Orçamento (R$)', 'Orçamento aprovado em', 'Sinal (R$)', 'Laudo', 'Garantia do reparo até', 'Entregue em', 'Venda da entrega', 'Fotos no sistema'],
    linhas: os.map((o) => [
      numero('OS', o.numero), o.abertura, rotulo(ROTULO_TIPO_OS, o.tipo), rotulo(ROTULO_STATUS_OS, o.status), o.cliente, documentoFormatado(o.documentoCliente), o.aparelho,
      o.imei, o.serial, lista(o.defeitos), o.relato, o.acessorios, o.tecnico, o.previsao, reais(o.orcamentoTotal), o.orcamentoAprovadoEm, reais(o.sinal), o.laudo,
      o.garantiaFim, o.entregueEm, numero('VD', o.venda), o.fotos,
    ]),
  };
}

export function planilhaItensOs(is: readonly ItemOsExp[]): Planilha {
  return {
    arquivo: 'ordens-de-servico-orcamento.csv', titulo: 'Itens do orçamento de cada OS',
    cabecalho: ['OS', 'Tipo', 'Descrição', 'Quantidade', 'Preço unitário (R$)', 'Total (R$)'],
    linhas: is.map((i) => [numero('OS', i.os), rotulo(ROTULO_ITEM_OS, i.tipo), i.descricao, i.quantidade, reais(i.precoUnitario), reais(i.precoUnitario * i.quantidade)]),
  };
}

function situacaoConta(c: ContaExp): string {
  if (c.canceladaEm) return 'Cancelada';
  if (c.pagoEm) return c.tipo === 'receber' ? 'Recebida' : 'Paga';
  if (c.valorPago > 0) return 'Paga em parte';
  return 'Em aberto';
}

export function planilhaContas(cs: readonly ContaExp[]): Planilha {
  return {
    arquivo: 'financeiro-contas.csv', titulo: 'Contas a pagar e a receber (inclui o crediário)',
    cabecalho: ['Tipo', 'Descrição', 'Categoria', 'Fixa ou variável', 'Pessoa', 'Valor (R$)', 'Já pago (R$)', 'Vencimento', 'Pago em', 'Parcela', 'Crediário', 'Situação', 'Observação', 'Exemplo'],
    linhas: cs.map((c) => [
      rotulo(ROTULO_TIPO_LANCAMENTO, c.tipo), c.descricao, c.categoria, c.natureza ? rotulo(ROTULO_NATUREZA, c.natureza) : null, c.pessoa, reais(c.valor), reais(c.valorPago),
      c.vencimento, c.pagoEm, c.parcela && c.parcelas ? `${c.parcela}/${c.parcelas}` : null, simOuVazio(c.crediario), situacaoConta(c), c.observacao, simOuVazio(c.exemplo),
    ]),
  };
}

export function planilhaCaixas(cs: readonly CaixaExp[]): Planilha {
  return {
    arquivo: 'financeiro-caixas.csv', titulo: 'Caixas abertos e fechados',
    cabecalho: ['Loja', 'Situação', 'Aberto em', 'Aberto por', 'Fechado em', 'Fechado por', 'Diferença na conferência (R$)', 'Motivo da diferença'],
    linhas: cs.map((c) => [c.loja, rotulo(ROTULO_CAIXA, c.status), c.abertoEm, c.abertoPor, c.fechadoEm, c.fechadoPor, reais(c.diferenca), c.motivoDiferenca]),
  };
}

export function planilhaMovimentosCaixa(ms: readonly MovimentoCaixaExp[]): Planilha {
  return {
    arquivo: 'financeiro-movimentos-do-caixa.csv', titulo: 'Entradas e saídas do caixa',
    cabecalho: ['Data', 'Tipo', 'Forma', 'Valor (R$)', 'Descrição', 'Usuário'],
    linhas: ms.map((m) => [m.data, rotulo(ROTULO_MOVIMENTO_CAIXA, m.tipo), rotulo(ROTULO_FORMA_VENDA, m.forma), reais(m.valor), m.descricao, m.usuario]),
  };
}

export function planilhaMovimentosConta(ms: readonly MovimentoContaExp[]): Planilha {
  return {
    arquivo: 'financeiro-onde-esta-o-dinheiro.csv', titulo: 'Movimentos das contas (caixa, banco e maquininha)',
    cabecalho: ['Data', 'Conta', 'Origem', 'Valor (R$)', 'Descrição'],
    linhas: ms.map((m) => [m.data, m.conta, rotulo(ROTULO_ORIGEM_CONTA, m.origem), reais(m.valor), m.descricao]),
  };
}

/** Todas as planilhas, na ordem em que aparecem no LEIA-ME. */
export function planilhasDaLoja(d: DadosExportacao): Planilha[] {
  return [
    planilhaClientes(d.clientes), planilhaAparelhos(d.aparelhos), planilhaProdutos(d.produtos), planilhaServicos(d.servicos),
    planilhaVendas(d.vendas), planilhaItensVenda(d.itensVenda), planilhaCustosVenda(d.custosVenda), planilhaPagamentos(d.pagamentos), planilhaDevolucoes(d.devolucoes),
    planilhaOs(d.os), planilhaItensOs(d.itensOs), planilhaContas(d.contas), planilhaCaixas(d.caixas),
    planilhaMovimentosCaixa(d.movimentosCaixa), planilhaMovimentosConta(d.movimentosConta),
  ];
}

/** Explica o arquivo para quem abrir o .zip (texto simples, com BOM para os acentos no Bloco de Notas). */
export function leiaMe(loja: string, geradoEm: string, ps: readonly Planilha[]): string {
  const linhas = [
    `Dados da loja ${loja}, exportados do Givtec em ${geradoEm} (horário de Brasília).`,
    '',
    'Cada arquivo .csv abre no Excel, no Google Planilhas ou no LibreOffice.',
    'Colunas separadas por ponto e vírgula. Valores em reais, com vírgula nos centavos (coluna com "(R$)" no nome).',
    'As fotos não vêm neste arquivo; a coluna "Fotos no sistema" diz quantas existem. Para recebê-las, fale com o suporte.',
    'A senha de desbloqueio dos aparelhos guardada nas OS nunca é exportada.',
    '',
    'Este arquivo tem dados pessoais dos seus clientes (CPF, WhatsApp, endereço). Guarde com cuidado e não compartilhe.',
    '',
    'Arquivos:',
    ...ps.map((p) => `- ${p.arquivo}: ${p.titulo} (${p.linhas.length} ${p.linhas.length === 1 ? 'linha' : 'linhas'})`),
  ];
  return '﻿' + linhas.join('\r\n') + '\r\n';
}

export const NOME_LEIA_ME = 'LEIA-ME.txt';

/** Arquivos que vão dentro do .zip: o LEIA-ME e um CSV por planilha. */
export function arquivosDaExportacao(loja: string, geradoEm: string, d: DadosExportacao): { nome: string; conteudo: string }[] {
  const ps = planilhasDaLoja(d);
  return [{ nome: NOME_LEIA_ME, conteudo: leiaMe(loja, geradoEm, ps) }, ...ps.map((p) => ({ nome: p.arquivo, conteudo: gerarCsv(p.cabecalho, p.linhas) }))];
}

/** "givtec-loja-do-ze-2026-12-09.zip": nome da loja sem acento, só letras, números e hífen. */
export function nomeArquivoExportacao(loja: string, dia: string): string {
  const base = loja.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return `givtec-${base || 'loja'}-${dia}.zip`;
}

/** Resumo para a auditoria: quantas linhas saíram de cada planilha (nunca os dados). */
export function resumoExportacao(d: DadosExportacao): Record<string, number> {
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, (v as unknown[]).length]));
}
