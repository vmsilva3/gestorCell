// Ficha do aparelho: dados, origem, histórico e as ações que mudam o aparelho.
// Tudo na transação do comEmpresa (a RLS limita à empresa da sessão).
import { ErroDominio, formatarReais, ratear, ROTULO_STATUS, validarEstornoBaixa, validarTransicao, type Centavos, type StatusItem } from '@gestorcell/core';
import { mudarMarcadores } from './regras.ts';
import type { Transacao } from '../db/acesso.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface EventoHistorico {
  quando: string;
  oQue: string;
  quem: string | null;
  /** Valor ligado ao evento (custo da entrada, frete). null quando não há ou não pode ver. */
  valor: Centavos | null;
}

export interface Ficha {
  id: string;
  modelo: string;
  capacidadeGb: number | null;
  cor: string | null;
  imei1: string | null;
  imei2: string | null;
  serial: string | null;
  condicao: string;
  bateria: number | null;
  status: StatusItem;
  motivoBaixa: string | null;
  preco: Centavos | null;
  /** Só com permissão de ver custo. */
  custo: Centavos | null;
  custoExtra: Centavos | null;
  garantiaFim: string | null;
  exemplo: boolean;
  entrada: { id: string; numero: number; data: string; tipo: string; fornecedor: string | null } | null;
  marcadores: string[];
  /** Última venda concluída deste aparelho (resultado e garantia da ficha). */
  venda: {
    id: string; numero: number; data: string; cliente: { id: string; nome: string } | null;
    /** Valor do aparelho na venda (com o desconto rateado). */
    valor: Centavos;
    /** Só com permissão de ver custo. */
    custo: Centavos | null; taxa: Centavos | null;
    formas: string;
  } | null;
  historico: EventoHistorico[];
}

const ROTULO_FORMA: Record<string, string> = { dinheiro: 'dinheiro', pix: 'Pix', debito: 'débito', credito: 'crédito' };

const TIPO_ENTRADA: Record<string, string> = { compra: 'compra', troca: 'troca', ajuste: 'estoque inicial', cliente: 'compra de cliente' };

export async function lerFicha(tx: Transacao, id: string, verCusto: boolean): Promise<Ficha | null> {
  if (!UUID.test(id)) return null;
  const [i] = await tx<(Omit<Ficha, 'entrada' | 'historico'> & {
    entradaId: string | null; entradaNumero: number | null; entradaData: string | null; entradaTipo: string | null; fornecedor: string | null;
    entradaQuem: string | null; entradaCriada: string | null;
  })[]>`
    select i.id, m.nome as modelo, m.capacidade_gb as "capacidadeGb", m.cor, i.imei1, i.imei2, i.serial, i.condicao,
           i.bateria, i.status, i.motivo_baixa as "motivoBaixa", i.preco, i.custo, i.custo_extra as "custoExtra",
           i.garantia_fim::text as "garantiaFim", i.exemplo, i.marcadores,
           e.id as "entradaId", e.numero as "entradaNumero", e.data::text as "entradaData", e.tipo as "entradaTipo", p.nome as fornecedor,
           u.nome as "entradaQuem", to_char(e.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS') as "entradaCriada"
      from item_serializado i
      join modelo m on m.id = i.modelo_id
      left join entrada e on e.empresa_id = i.empresa_id and e.id = i.entrada_id
      left join pessoa p on p.empresa_id = e.empresa_id and p.id = coalesce(e.fornecedor_id, e.cliente_id)
      left join usuario u on u.empresa_id = e.empresa_id and u.id = e.usuario_id
     where i.id = ${id}`;
  if (!i) return null;

  const movimentos = await tx<{ quando: string; de: StatusItem | null; para: StatusItem; motivo: string | null; quem: string | null }[]>`
    select to_char(mv.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS') as quando, mv.de_status as de, mv.para_status as para, mv.motivo, u.nome as quem
      from movimento_estoque mv
      left join usuario u on u.empresa_id = mv.empresa_id and u.id = mv.usuario_id
     where mv.item_id = ${id}
     order by mv.criado_em, mv.id`;
  const precos = await tx<{ quando: string; quem: string | null; de: number | null; para: number | null }[]>`
    select to_char(a.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS') as quando, u.nome as quem, (a.dados ->> 'preco_de')::bigint as de, (a.dados ->> 'preco_para')::bigint as para
      from auditoria a
      left join usuario u on u.empresa_id = a.empresa_id and u.id = a.usuario_id
     where a.entidade = 'aparelho' and a.entidade_id = ${id} and a.acao = 'alterar_preco'
     order by a.criado_em, a.id`;

  const [v] = await tx<{
    id: string; numero: number; data: string; quando: string; clienteId: string | null; cliente: string | null; quem: string | null;
    valor: number; custo: number; taxas: number; itens: { id: number; total: number }[]; itemId: number;
    formas: { forma: string; parcelas: number }[];
  }[]>`
    select v.id, v.numero::int as numero, (v.criado_em at time zone 'America/Sao_Paulo')::date::text as data,
           to_char(v.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS') as quando,
           p.id as "clienteId", p.nome as cliente, u.nome as quem, vi.total::int as valor, (vi.custo_unitario * vi.quantidade)::bigint::int as custo,
           v.taxas::int as taxas, vi.id::int as "itemId",
           (select jsonb_agg(jsonb_build_object('id', x.id, 'total', x.total) order by x.id) from venda_item x where x.empresa_id = v.empresa_id and x.venda_id = v.id) as itens,
           (select jsonb_agg(jsonb_build_object('forma', g.forma, 'parcelas', g.parcelas) order by g.valor desc) from venda_pagamento g where g.empresa_id = v.empresa_id and g.venda_id = v.id) as formas
      from venda_item vi
      join venda v on v.empresa_id = vi.empresa_id and v.id = vi.venda_id
      left join pessoa p on p.empresa_id = v.empresa_id and p.id = v.cliente_id
      left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
     where vi.item_id = ${id} and v.status = 'concluida'
     order by v.criado_em desc limit 1`;
  let venda: Ficha['venda'] = null;
  const historicoVenda: EventoHistorico[] = [];
  if (v) {
    // taxa da maquininha da venda dividida entre os itens pelo valor de cada um
    const itens = v.itens ?? [];
    const pos = itens.findIndex((x) => Number(x.id) === v.itemId);
    const taxa = pos >= 0 && v.taxas > 0 ? ratear(v.taxas, itens.map((x) => Number(x.total)))[pos] ?? 0 : 0;
    const formas = (v.formas ?? []).map((g) => `${ROTULO_FORMA[g.forma] ?? g.forma}${g.forma === 'credito' && g.parcelas > 1 ? ` ${g.parcelas}x` : ''}`).join(' + ');
    venda = {
      id: v.id, numero: v.numero, data: v.data, cliente: v.clienteId && v.cliente ? { id: v.clienteId, nome: v.cliente } : null,
      valor: v.valor, custo: verCusto ? v.custo : null, taxa: verCusto ? taxa : null, formas,
    };
    historicoVenda.push({
      quando: v.quando,
      oQue: `Venda VD ${String(v.numero).padStart(6, '0')}${v.cliente ? ` para ${v.cliente}` : ''}${formas ? ` · ${formas}` : ''}`,
      quem: v.quem, valor: v.valor,
    });
  }

  const historico: EventoHistorico[] = [...historicoVenda];
  if (i.entradaNumero !== null) {
    const origem = i.entradaTipo === 'compra' && i.fornecedor ? `compra do fornecedor ${i.fornecedor}`
      : i.entradaTipo === 'cliente' && i.fornecedor ? `compra de cliente (usado) de ${i.fornecedor}`
        : (TIPO_ENTRADA[i.entradaTipo ?? ''] ?? 'entrada');
    historico.push({
      quando: i.entradaCriada ?? i.entradaData ?? '',
      oQue: `Entrada EN ${String(i.entradaNumero).padStart(6, '0')} · ${origem}`,
      quem: i.entradaQuem,
      valor: verCusto ? i.custo : null,
    });
    if (verCusto && (i.custoExtra ?? 0) > 0) {
      historico.push({ quando: i.entradaCriada ?? '', oQue: 'Frete e outros custos rateados', quem: null, valor: i.custoExtra });
    }
  }
  for (const m of movimentos) {
    if (m.de === null) {
      historico.push({ quando: m.quando, oQue: `Entrou como ${ROTULO_STATUS[m.para]}`, quem: m.quem, valor: null });
    } else if (m.de === 'baixado') {
      historico.push({ quando: m.quando, oQue: `Baixa estornada → ${ROTULO_STATUS[m.para]}${m.motivo ? ` · ${m.motivo}` : ''}`, quem: m.quem, valor: null });
    } else {
      const motivo = m.para === 'baixado' && m.motivo ? ` · ${m.motivo}` : '';
      historico.push({ quando: m.quando, oQue: `Situação: ${ROTULO_STATUS[m.de]} → ${ROTULO_STATUS[m.para]}${motivo}`, quem: m.quem, valor: null });
    }
  }
  for (const p of precos) {
    const fmt = (v: number | null) => (v === null ? 'sem preço' : formatarReais(v));
    historico.push({ quando: p.quando, oQue: `Preço: ${fmt(p.de)} → ${fmt(p.para)}`, quem: p.quem, valor: null });
  }
  historico.sort((a, b) => a.quando.localeCompare(b.quando));

  return {
    id: i.id, modelo: i.modelo, capacidadeGb: i.capacidadeGb, cor: i.cor, imei1: i.imei1, imei2: i.imei2, serial: i.serial,
    condicao: i.condicao, bateria: i.bateria, status: i.status, motivoBaixa: i.motivoBaixa, preco: i.preco,
    custo: verCusto ? i.custo : null, custoExtra: verCusto ? i.custoExtra : null, garantiaFim: i.garantiaFim, exemplo: i.exemplo,
    entrada: i.entradaNumero === null || i.entradaId === null ? null : { id: i.entradaId, numero: i.entradaNumero, data: i.entradaData ?? '', tipo: i.entradaTipo ?? '', fornecedor: i.fornecedor },
    marcadores: i.marcadores ?? [], venda, historico,
  };
}

async function travar(tx: Transacao, id: string): Promise<{ status: StatusItem; preco: number | null }> {
  if (!UUID.test(id)) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  const [a] = await tx<{ status: StatusItem; preco: number | null }[]>`
    select status, preco from item_serializado where id = ${id} for update`;
  if (!a) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  return a;
}

async function auditar(tx: Transacao, empresaId: string, usuarioId: string, acao: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${empresaId}, ${usuarioId}, ${acao}, 'aparelho', ${id}, ${tx.json(dados as never)})`;
}

export interface Quem { empresaId: string; usuarioId: string }

export async function mudarSituacao(tx: Transacao, id: string, para: StatusItem, q: Quem): Promise<void> {
  const a = await travar(tx, id);
  validarTransicao(a.status, para);
  await tx`update item_serializado set status = ${para} where id = ${id}`;
  await auditar(tx, q.empresaId, q.usuarioId, 'mudar_situacao', id, { de: a.status, para });
}

export async function darBaixa(tx: Transacao, id: string, motivo: string, q: Quem): Promise<void> {
  const a = await travar(tx, id);
  validarTransicao(a.status, 'baixado', motivo);
  await tx`update item_serializado set status = 'baixado', motivo_baixa = ${motivo} where id = ${id}`;
  await auditar(tx, q.empresaId, q.usuarioId, 'baixa', id, { de: a.status, motivo });
}

/**
 * Estorno da baixa feita por engano: volta "Em revisão" pela função
 * `estornar_baixa` do banco (0056), que confere tudo de novo, grava o motivo
 * no histórico e na auditoria. A baixa continua no histórico.
 */
export async function estornarBaixa(tx: Transacao, id: string, motivo: unknown): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  const [a] = await tx<{ status: StatusItem; motivoBaixa: string | null }[]>`
    select status, motivo_baixa as "motivoBaixa" from item_serializado where id = ${id}`;
  if (!a) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  const m = validarEstornoBaixa(a.status, a.motivoBaixa, typeof motivo === 'string' ? motivo : '');
  await tx`select estornar_baixa(${id}, ${m})`;
}

export async function alterarPreco(tx: Transacao, id: string, preco: Centavos | null, q: Quem): Promise<void> {
  const a = await travar(tx, id);
  if (a.status === 'vendido' || a.status === 'baixado') {
    throw new ErroDominio('PRECO_FECHADO', `Aparelho ${ROTULO_STATUS[a.status].toLowerCase()} não muda de preço.`);
  }
  if (a.preco === preco) return;
  await tx`update item_serializado set preco = ${preco} where id = ${id}`;
  await auditar(tx, q.empresaId, q.usuarioId, 'alterar_preco', id, { preco_de: a.preco, preco_para: preco });
}

/**
 * IMEI (ou série) de um aparelho que entrou com IMEI pendente. Só para quem
 * ainda está no estoque e sem identificação; o banco recusa IMEI repetido.
 */
export async function informarIdentificacao(tx: Transacao, id: string, ids: { imei1: string | null; serial: string | null }, q: Quem): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  const [a] = await tx<{ status: StatusItem; pendente: boolean }[]>`
    select status, (imei1 is null and serial is null) as pendente from item_serializado where id = ${id} for update`;
  if (!a) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  if (!a.pendente) throw new ErroDominio('IMEI_JA_INFORMADO', 'Este aparelho já tem IMEI ou número de série.');
  if (a.status === 'vendido' || a.status === 'baixado') throw new ErroDominio('APARELHO_FORA_DO_ESTOQUE', 'Este aparelho não está mais no estoque.');
  await tx`update item_serializado set imei1 = ${ids.imei1}, serial = ${ids.serial} where id = ${id}`;
  await auditar(tx, q.empresaId, q.usuarioId, 'informar_imei', id, ids);
}

/** Inclui ou tira um marcador do aparelho ("Bateria trocada"); fica na auditoria. */
export async function mudarMarcador(tx: Transacao, id: string, op: 'incluir' | 'tirar', texto: unknown, q: Quem): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  const [a] = await tx<{ marcadores: string[] }[]>`select marcadores from item_serializado where id = ${id} for update`;
  if (!a) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  const novos = mudarMarcadores(a.marcadores, op, texto);
  if (novos.length === a.marcadores.length && novos.every((m, n) => m === a.marcadores[n])) return;
  await tx`update item_serializado set marcadores = ${novos}::text[] where id = ${id}`;
  await auditar(tx, q.empresaId, q.usuarioId, 'marcador', id, { op, marcadores: novos });
}

/** Marcadores já usados na loja, para sugerir no "+ Adicionar". */
export async function marcadoresDaLoja(tx: Transacao): Promise<string[]> {
  const linhas = await tx<{ m: string }[]>`
    select m from (select distinct unnest(marcadores) as m from item_serializado where cardinality(marcadores) > 0) x order by lower(m) limit 50`;
  return linhas.map((l) => l.m);
}
