// PDV, na transação do comEmpresa: busca, clientes, configuração e venda.
import { ErroDominio, hojeNoFuso, lerWhatsapp, precoDaTroca, problemasDoChecklist, type Centavos, type FormaPagamento } from '@gestorcell/core';
import { caixaAbertoId } from '../caixa/dados.ts';
import { checklistDaLoja, lerMargensAlvo } from '../checklist/dados.ts';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';
import { listarMaquininhas } from '../maquininhas/dados.ts';
import { lojaPrincipal } from '../produtos/dados.ts';
import { montarVenda, type Carrinho, type ConfigVenda, type ItemDoBanco, type MaquininhaTaxas, type Permissoes } from './regras.ts';

export interface Quem { empresaId: string; usuarioId: string }

/** Resultado da busca no PDV. `custo` só vai quando o perfil pode ver custo. */
export interface ItemParaVenda {
  tipo: 'aparelho' | 'produto';
  id: string;
  descricao: string;
  detalhe: string;
  preco: Centavos | null;
  custo: Centavos | null;
  /** Produto: quanto tem no estoque. */
  saldo: number | null;
  status: string | null;
  /** Aparelho com IMEI pendente: o PDV pede o IMEI antes de pôr na venda. */
  pendente: boolean;
  /** Só no retrato para vender sem internet: o que a busca local compara. */
  imei1?: string | null;
  imei2?: string | null;
  serial?: string | null;
  codigo?: string | null;
}

/** IMEI, série, código de barras ou nome. IMEI ou código exato vem primeiro. */
export async function buscarParaVenda(tx: Transacao, texto: string, verCusto: boolean): Promise<ItemParaVenda[]> {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const codigo = t.replace(/[\s.-]/g, '').toUpperCase();
  const padrao = `%${escaparLike(t)}%`;
  const aparelhos = await tx<(ItemParaVenda & { custo: number })[]>`
    select 'aparelho' as tipo, i.id, m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as descricao,
           coalesce('IMEI ' || i.imei1, 'Série ' || i.serial, 'IMEI pendente') || ' · ' || i.condicao || coalesce(' · bateria ' || i.bateria || '%', '') as detalhe,
           i.preco, (i.custo + i.custo_extra) as custo, null::int as saldo, i.status, (i.imei1 is null and i.serial is null) as pendente
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.status in ('disponivel', 'reservado')
       and (i.imei1 = ${codigo} or i.imei2 = ${codigo} or i.serial = ${codigo}
            or (length(${codigo}) between 4 and 14 and (right(i.imei1, length(${codigo})) = ${codigo}
                or right(i.imei2, length(${codigo})) = ${codigo} or right(i.serial, length(${codigo})) = ${codigo}))
            or (m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '')) ilike ${padrao})
     order by (${codigo} in (i.imei1, i.imei2, i.serial)) is true desc, (i.imei1 is null and i.serial is null), i.criado_em
     limit 20`;
  const produtos = await tx<(ItemParaVenda & { custo: number })[]>`
    select 'produto' as tipo, p.id, p.nome as descricao, coalesce('Código ' || p.codigo_barras, 'Sem código') as detalhe,
           p.preco, p.custo_medio as custo, coalesce((select sum(quantidade) from produto_saldo s where s.produto_id = p.id), 0)::int as saldo,
           null as status, false as pendente
      from produto p
     where p.ativo and (p.codigo_barras = ${codigo} or p.nome ilike ${padrao})
     order by (p.codigo_barras = ${codigo}) desc nulls last, lower(p.nome)
     limit 20`;
  return [...aparelhos, ...produtos].map((i) => ({ ...i, custo: verCusto ? i.custo : null }));
}

/** Limite do retrato: uma loja de celular raramente passa disso à venda. */
export const LIMITE_RETRATO = 3000;

export interface RetratoParaVenda { itens: ItemParaVenda[]; clientes: ClienteNaVenda[]; em: string }

/**
 * Cópia do que está à venda e dos clientes, para o PDV buscar sem internet
 * (fica só na memória da tela). Mesmo formato da busca; custo só para quem pode ver.
 */
export async function retratoParaVenda(tx: Transacao, verCusto: boolean): Promise<RetratoParaVenda> {
  const aparelhos = await tx<(ItemParaVenda & { custo: number })[]>`
    select 'aparelho' as tipo, i.id, m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as descricao,
           coalesce('IMEI ' || i.imei1, 'Série ' || i.serial, 'IMEI pendente') || ' · ' || i.condicao || coalesce(' · bateria ' || i.bateria || '%', '') as detalhe,
           i.preco, (i.custo + i.custo_extra) as custo, null::int as saldo, i.status, (i.imei1 is null and i.serial is null) as pendente,
           i.imei1, i.imei2, i.serial, null::text as codigo
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.status in ('disponivel', 'reservado')
     order by i.criado_em limit ${LIMITE_RETRATO}`;
  const produtos = await tx<(ItemParaVenda & { custo: number })[]>`
    select 'produto' as tipo, p.id, p.nome as descricao, coalesce('Código ' || p.codigo_barras, 'Sem código') as detalhe,
           p.preco, p.custo_medio as custo, coalesce((select sum(quantidade) from produto_saldo s where s.produto_id = p.id), 0)::int as saldo,
           null as status, false as pendente, null::text as imei1, null::text as imei2, null::text as serial, p.codigo_barras as codigo
      from produto p where p.ativo
     order by lower(p.nome) limit ${LIMITE_RETRATO}`;
  const clientes = await tx<ClienteNaVenda[]>`
    select id, nome, whatsapp, origem from pessoa where eh_cliente order by criado_em desc limit ${LIMITE_RETRATO}`;
  return {
    itens: [...aparelhos, ...produtos].map((i) => ({ ...i, custo: verCusto ? Number(i.custo) : null, preco: i.preco === null ? null : Number(i.preco) })),
    clientes: [...clientes],
    em: new Date().toISOString(),
  };
}

export async function configVenda(tx: Transacao): Promise<ConfigVenda> {
  const [c] = await tx<{ d: number; l: number; s: number; u: number; p: number }[]>`
    select desconto_maximo_bps as d, garantia_lacrado_dias as l, garantia_seminovo_dias as s,
           garantia_usado_dias as u, garantia_produto_dias as p from empresa`;
  if (!c) throw new Error('empresa da sessão não encontrada');
  return { descontoMaximoBps: c.d, garantiaDias: { lacrado: c.l, seminovo: c.s, usado: c.u, produto: c.p } };
}

export async function salvarConfigVenda(tx: Transacao, c: ConfigVenda, q: Quem): Promise<void> {
  await tx`update empresa set desconto_maximo_bps = ${c.descontoMaximoBps}, garantia_lacrado_dias = ${c.garantiaDias.lacrado},
             garantia_seminovo_dias = ${c.garantiaDias.seminovo}, garantia_usado_dias = ${c.garantiaDias.usado},
             garantia_produto_dias = ${c.garantiaDias.produto}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'config_venda', 'empresa', ${q.empresaId}, ${tx.json({ ...c })})`;
}

export interface ClienteNaVenda { id: string; nome: string; whatsapp: string | null; origem: string | null }

export async function buscarClientes(tx: Transacao, texto: string): Promise<ClienteNaVenda[]> {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const digitos = t.replace(/\D/g, '');
  const linhas = await tx<ClienteNaVenda[]>`
    select id, nome, whatsapp, origem from pessoa
     where eh_cliente and (nome ilike ${`%${escaparLike(t)}%`} or (length(${digitos}) >= 4 and whatsapp like ${`%${digitos}%`}))
     order by lower(nome) limit 10`;
  return [...linhas];
}

/** Cadastro rápido: nome e WhatsApp; origem perguntada aqui (de onde vêm as vendas). */
export async function criarClienteRapido(tx: Transacao, d: { nome: string; whatsapp: string; origem: string }, q: Quem): Promise<ClienteNaVenda> {
  const nome = d.nome.replace(/\s+/g, ' ').trim();
  if (nome.length < 2 || nome.length > 160) throw new ErroDominio('NOME_INVALIDO', 'Informe o nome do cliente.');
  const whatsapp = lerWhatsapp(d.whatsapp);
  const origem = d.origem.trim().slice(0, 60) || null;
  const [existente] = await tx<ClienteNaVenda[]>`select id, nome, whatsapp, origem from pessoa where eh_cliente and whatsapp = ${whatsapp} limit 1`;
  if (existente) return existente;
  const [c] = await tx<ClienteNaVenda[]>`
    insert into pessoa (empresa_id, nome, whatsapp, eh_cliente, origem) values (${q.empresaId}, ${nome}, ${whatsapp}, true, ${origem})
    returning id, nome, whatsapp, origem`;
  if (!c) throw new Error('cliente não foi gravado');
  return c;
}

/** Itens do carrinho como o banco os vê (preço de tabela, custo, condição), só os que ainda estão à venda. */
export async function itensDoBanco(tx: Transacao, linhas: readonly { tipo: 'aparelho' | 'produto'; id: string }[]): Promise<ItemDoBanco[]> {
  const aparelhos = linhas.filter((l) => l.tipo === 'aparelho').map((l) => l.id);
  const produtos = linhas.filter((l) => l.tipo === 'produto').map((l) => l.id);
  const a = aparelhos.length === 0 ? [] : await tx<ItemDoBanco[]>`
    select 'aparelho' as tipo, i.id, m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as descricao, i.preco as "precoTabela",
           (i.custo + i.custo_extra) as custo, i.condicao
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.id = any(${aparelhos}::uuid[]) and i.status in ('disponivel', 'reservado')`;
  const p = produtos.length === 0 ? [] : await tx<ItemDoBanco[]>`
    select 'produto' as tipo, id, nome as descricao, preco as "precoTabela", custo_medio as custo, null as condicao
      from produto where id = any(${produtos}::uuid[]) and ativo`;
  return [...a, ...p];
}

export async function maquininhasTaxas(tx: Transacao): Promise<MaquininhaTaxas[]> {
  return (await listarMaquininhas(tx, true)).map((m) => ({ id: m.id, debitoBps: m.debitoBps, creditoBps: m.creditoBps }));
}

export interface VendaRegistrada { vendaId: string; numero: number }

/** Confere tudo de novo no servidor e grava pela registrar_venda (que confere mais uma vez no banco). */
/** `hoje`: dia da venda (a garantia conta dele); a venda guardada sem internet passa o dia em que foi feita. */
export async function finalizarVenda(tx: Transacao, carrinho: Carrinho, pode: Permissoes, esperaId: string | null = null, orcamentoId: string | null = null, hoje: string = hojeNoFuso(), caixaOriginal: string | null = null): Promise<VendaRegistrada> {
  const caixaId = await caixaAbertoId(tx);
  // registrar_venda trava e confere este mesmo caixa, mesmo se o turno mudar.
  if (caixaOriginal !== null && caixaId !== caixaOriginal) {
    throw new ErroDominio('CAIXA_DA_VENDA_FECHADO', 'O caixa em que a venda foi feita já foi fechado. Abra a venda no Vender para lançar no caixa aberto agora.');
  }
  if (!caixaId) throw new ErroDominio('CAIXA_FECHADO', 'Abra o caixa antes de vender.');
  // Só uma aba pode consumir a espera. Se a venda falhar, a transação devolve a espera.
  if (esperaId !== null) {
    const retirada = UUID.test(esperaId) ? await tx`delete from venda_espera where id = ${esperaId}` : null;
    if (!retirada?.count) throw new ErroDominio('ESPERA_ENCERRADA', 'Esta venda em espera já foi finalizada ou descartada. Confira a lista de vendas.');
  }
  const lojaId = await lojaPrincipal(tx);
  const [itens, maquininhas, config] = [await itensDoBanco(tx, carrinho.linhas), await maquininhasTaxas(tx), await configVenda(tx)];
  const { corpo } = montarVenda(carrinho, itens, maquininhas, config, pode, hoje, { lojaId, caixaId });
  if (carrinho.trocas.length > 0) {
    const ids = [...new Set(carrinho.trocas.map((t) => t.modeloId))];
    const achados = await tx<{ id: string }[]>`select id from modelo where id = any(${ids}::text[]) and ativo`;
    if (achados.length !== ids.length) throw new ErroDominio('TROCA_SEM_MODELO', 'Escolha o modelo do aparelho da troca na lista do catálogo.');
  }
  // CPF informado na troca fica no cadastro do cliente (sai no termo)
  if (carrinho.cpfCliente && carrinho.clienteId) {
    await tx`update pessoa set documento = ${carrinho.cpfCliente} where id = ${carrinho.clienteId} and eh_cliente`;
  }
  const [r] = await tx<{ r: { venda_id: string; numero: number } }[]>`select registrar_venda(${tx.json(corpo as never)}) as r`;
  if (!r) throw new Error('registrar_venda não devolveu resultado');
  if (carrinho.trocas.length > 0) await precificarTrocas(tx, r.r.venda_id);
  // "Virar venda": o orçamento fica ligado à venda; se outra pessoa já vendeu ou cancelou, nada é gravado
  if (orcamentoId !== null) {
    const o = !UUID.test(orcamentoId) ? null : await tx`
      update orcamento_venda set status = 'vendido', venda_id = ${r.r.venda_id} where id = ${orcamentoId} and status in ('aberto', 'aceito')`;
    if (!o || o.count === 0) throw new ErroDominio('ORCAMENTO_FECHADO', 'Este orçamento já foi vendido ou cancelado. Confira em Vendas › Orçamentos.');
  }
  return { vendaId: r.r.venda_id, numero: Number(r.r.numero) };
}

/**
 * Aparelho que entrou na troca já fica com o preço sugerido pela margem-alvo da
 * condição (decisão do dono, A10); a loja muda na ficha, na revisão. Mesma transação da venda.
 */
async function precificarTrocas(tx: Transacao, vendaId: string): Promise<void> {
  const margens = await lerMargensAlvo(tx);
  const trocados = await tx<{ id: string; custo: string; condicao: 'seminovo' | 'usado' }[]>`
    select i.id, i.custo::text as custo, i.condicao
      from venda_troca t join item_serializado i on i.empresa_id = t.empresa_id and i.id = t.item_id
     where t.venda_id = ${vendaId} and i.preco is null and i.condicao in ('seminovo', 'usado')`;
  for (const t of trocados) {
    await tx`update item_serializado set preco = ${precoDaTroca(Number(t.custo), t.condicao, margens)} where id = ${t.id}`;
  }
}

/** Cancela pela função do banco (estorno, estoque, troca devolvida). */
export async function cancelarVenda(tx: Transacao, id: string, motivo: string): Promise<{ numero: number; estorno: number }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
  const [r] = await tx<{ r: { numero: number; estorno: number } }[]>`select cancelar_venda(${id}, ${motivo}) as r`;
  return { numero: Number(r!.r.numero), estorno: Number(r!.r.estorno) };
}

export interface VendaNaTela {
  id: string;
  numero: number;
  status: string;
  quando: string;
  vendedor: string | null;
  cliente: { nome: string; whatsapp: string | null } | null;
  subtotal: Centavos;
  desconto: Centavos;
  total: Centavos;
  cancelamento: { quando: string; quem: string | null; motivo: string } | null;
  /** Só com permissão de ver custo e lucro. */
  taxas: Centavos | null;
  custo: Centavos | null;
  itens: { id: number; descricao: string; quantidade: number; precoUnitario: Centavos; desconto: Centavos; total: Centavos; garantiaFim: string | null; itemId: string | null; devolvidaQtd: number; devolvidoValor: Centavos }[];
  devolucoes: { quando: string; quem: string | null; motivo: string; forma: string; valor: Centavos; itens: string }[];
  /** Venda da entrega de uma OS: não tem devolução de item. */
  daOs: boolean;
  /** Quanto ainda pode sair em reembolso (o que entrou em dinheiro, Pix, cartão ou sinal, menos o já devolvido). */
  reembolsavel: Centavos;
  pagamentos: { forma: FormaPagamento | 'troca'; valor: Centavos; parcelas: number; maquininha: string | null; previsao: string }[];
  trocas: { itemId: string; descricao: string; identificacao: string; valor: Centavos; problemas: string[] }[];
}

const UUID = /^[0-9a-f-]{36}$/i;

export async function lerVenda(tx: Transacao, id: string, verCusto: boolean): Promise<VendaNaTela | null> {
  if (!UUID.test(id)) return null;
  const [v] = await tx<(Omit<VendaNaTela, 'cliente' | 'itens' | 'pagamentos' | 'trocas' | 'cancelamento'> & {
    clienteNome: string | null; clienteWhatsapp: string | null; canceladaEm: string | null; canceladaPor: string | null; motivoCancelamento: string | null;
  })[]>`
    select v.id, v.numero::int as numero, v.status, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando,
           u.nome as vendedor, c.nome as "clienteNome", c.whatsapp as "clienteWhatsapp",
           v.subtotal, v.desconto, v.total, v.taxas, v.custo,
           to_char(v.cancelada_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "canceladaEm", uc.nome as "canceladaPor",
           v.motivo_cancelamento as "motivoCancelamento"
      from venda v
      left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
      left join usuario uc on uc.empresa_id = v.empresa_id and uc.id = v.cancelada_por
      left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id
     where v.id = ${id}`;
  if (!v) return null;
  const itens = await tx<VendaNaTela['itens']>`
    select i.id::int as id, i.descricao, i.quantidade, i.preco_unitario as "precoUnitario", i.desconto, i.total,
           to_char(i.garantia_fim, 'DD/MM/YYYY') as "garantiaFim", i.item_id as "itemId",
           coalesce((select sum(d.quantidade) from devolucao_item d where d.venda_item_id = i.id), 0)::int as "devolvidaQtd",
           coalesce((select sum(d.valor) from devolucao_item d where d.venda_item_id = i.id), 0)::bigint::int as "devolvidoValor"
      from venda_item i where i.venda_id = ${id} order by i.id`;
  const devolucoes = await tx<VendaNaTela['devolucoes']>`
    select to_char(d.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando, u.nome as quem, d.motivo, d.forma, d.valor::int as valor,
           (select string_agg(di.quantidade || '× ' || vi.descricao, ', ' order by di.id) from devolucao_item di join venda_item vi on vi.id = di.venda_item_id where di.devolucao_id = d.id) as itens
      from devolucao d left join usuario u on u.empresa_id = d.empresa_id and u.id = d.criado_por
     where d.venda_id = ${id} order by d.criado_em`;
  const [extra] = await tx<{ daOs: boolean; reembolsavel: number }[]>`
    select exists (select 1 from os where venda_id = ${id}) as "daOs",
           (coalesce((select sum(valor) from venda_pagamento where venda_id = ${id} and forma in ('dinheiro', 'pix', 'debito', 'credito', 'sinal')), 0)
            - coalesce((select sum(valor) from devolucao where venda_id = ${id}), 0))::bigint::int as reembolsavel`;
  const pagamentos = await tx<VendaNaTela['pagamentos']>`
    select p.forma, p.valor, p.parcelas, m.nome as maquininha, to_char(p.previsao, 'DD/MM/YYYY') as previsao
      from venda_pagamento p left join maquininha m on m.empresa_id = p.empresa_id and m.id = p.maquininha_id
     where p.venda_id = ${id} order by p.id`;
  const itensTroca = await checklistDaLoja(tx, 'troca');
  const trocas = await tx<{ itemId: string; descricao: string; identificacao: string; valor: number; checklist: Record<string, boolean> }[]>`
    select t.item_id as "itemId",
           m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as descricao,
           coalesce('IMEI ' || i.imei1, 'Série ' || i.serial) as identificacao, t.valor, t.checklist
      from venda_troca t join item_serializado i on i.empresa_id = t.empresa_id and i.id = t.item_id join modelo m on m.id = i.modelo_id
     where t.venda_id = ${id} order by t.id`;
  const { clienteNome, clienteWhatsapp, canceladaEm, canceladaPor, motivoCancelamento, ...resto } = v;
  return {
    ...resto,
    taxas: verCusto ? Number(v.taxas) : null,
    custo: verCusto ? Number(v.custo) : null,
    cliente: clienteNome ? { nome: clienteNome, whatsapp: clienteWhatsapp } : null,
    cancelamento: canceladaEm ? { quando: canceladaEm, quem: canceladaPor, motivo: motivoCancelamento ?? '' } : null,
    itens: itens.map((i) => ({ ...i, total: Number(i.total), precoUnitario: Number(i.precoUnitario), desconto: Number(i.desconto) })),
    devolucoes: [...devolucoes],
    daOs: extra?.daOs ?? false,
    reembolsavel: v.status === 'cancelada' ? 0 : Math.max(0, extra?.reembolsavel ?? 0),
    pagamentos: [...pagamentos],
    trocas: trocas.map((t) => ({ itemId: t.itemId, descricao: t.descricao, identificacao: t.identificacao, valor: Number(t.valor), problemas: problemasDoChecklist(t.checklist, itensTroca) })),
  };
}

export interface VendaNaLista { id: string; numero: number; quando: string; cliente: string | null; vendedor: string | null; total: Centavos; itens: number; status: string }

export async function listarVendas(tx: Transacao): Promise<VendaNaLista[]> {
  const linhas = await tx<VendaNaLista[]>`
    select v.id, v.numero::int as numero, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as quando,
           c.nome as cliente, u.nome as vendedor, v.total, v.status,
           (select count(*)::int from venda_item i where i.venda_id = v.id) as itens
      from venda v
      left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id
      left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
     order by v.criado_em desc limit 100`;
  return [...linhas];
}

export interface PedidoDevolucao { vendaId: string; motivo: string; forma: 'dinheiro' | 'pix'; destino: 'em_revisao' | 'disponivel'; itens: { vendaItemId: number; quantidade: number }[] }

/** Devolução parcial pela função do banco (estoque, reembolso no caixa, tudo junto). */
export async function devolverItens(tx: Transacao, p: PedidoDevolucao): Promise<{ valor: number; numero: number }> {
  if (!UUID.test(p.vendaId)) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
  const [r] = await tx<{ r: { valor: number; numero: number } }[]>`
    select devolver_itens(${tx.json({
      venda_id: p.vendaId, motivo: p.motivo, forma: p.forma, destino: p.destino,
      itens: p.itens.map((i) => ({ venda_item_id: i.vendaItemId, quantidade: i.quantidade })),
    })}) as r`;
  return { valor: Number(r!.r.valor), numero: Number(r!.r.numero) };
}
