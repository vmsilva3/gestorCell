// Relatórios essenciais, na transação do comEmpresa. Só leitura.
import { baseDaVenda, comissaoDaVenda, margemPorTipo, percentualDe, pode, resumirComissoes, type BaseComissao, type Centavos, type MargemDoTipo, type PessoaComissao, type Periodo, type VendidoPorTipo } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

export interface VendaRel { id: string; numero: number; data: string; cliente: string | null; vendedor: string | null; total: Centavos; custo: Centavos; taxas: Centavos; lucro: Centavos }
export interface RelatorioVendas {
  qtd: number; total: Centavos; desconto: Centavos; custo: Centavos; taxas: Centavos; lucro: Centavos;
  porVendedor: { nome: string; qtd: number; total: Centavos; lucro: Centavos }[];
  porForma: { forma: string; qtd: number; total: Centavos }[];
  vendas: VendaRel[];
}

export async function relatorioVendas(tx: Transacao, p: Periodo): Promise<RelatorioVendas> {
  const vendas = await tx<VendaRel[]>`
    select v.id, v.numero::int as numero, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as data,
           c.nome as cliente, u.nome as vendedor, (v.total - dv.valor)::int as total, (v.custo - dv.custo)::int as custo, v.taxas::int as taxas,
           (v.total - dv.valor - (v.custo - dv.custo) - v.taxas)::int as lucro
      from venda v left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id
      left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
      cross join lateral (select coalesce(sum(d.valor), 0) as valor, coalesce(sum(d.custo), 0) as custo from devolucao d where d.empresa_id = v.empresa_id and d.venda_id = v.id) dv
     where v.status = 'concluida' and (v.criado_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date
     order by v.criado_em desc limit 1000`;
  const [r] = await tx<{ desconto: number }[]>`
    select coalesce(sum(desconto), 0)::bigint::int as desconto from venda
     where status = 'concluida' and (criado_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date`;
  const porForma = await tx<RelatorioVendas['porForma']>`
    select pg.forma, count(*)::int as qtd, sum(pg.valor)::bigint::int as total
      from venda_pagamento pg join venda v on v.empresa_id = pg.empresa_id and v.id = pg.venda_id
     where v.status = 'concluida' and (v.criado_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date
     group by pg.forma order by 3 desc`;
  const mapa = new Map<string, { nome: string; qtd: number; total: number; lucro: number }>();
  for (const v of vendas) {
    const n = v.vendedor ?? 'Sem vendedor';
    const a = mapa.get(n) ?? { nome: n, qtd: 0, total: 0, lucro: 0 };
    a.qtd += 1; a.total += v.total; a.lucro += v.lucro;
    mapa.set(n, a);
  }
  const soma = (k: 'total' | 'custo' | 'taxas' | 'lucro') => vendas.reduce((a, v) => a + v[k], 0);
  return {
    qtd: vendas.length, total: soma('total'), desconto: r?.desconto ?? 0, custo: soma('custo'), taxas: soma('taxas'), lucro: soma('lucro'),
    porVendedor: [...mapa.values()].sort((a, b) => b.total - a.total), porForma: [...porForma], vendas: [...vendas],
  };
}

export interface AparelhoRel { id: string; descricao: string; imei: string | null; condicao: string; status: string; custo: Centavos; preco: Centavos | null; dias: number }

export async function relatorioEstoque(tx: Transacao, hoje: string): Promise<AparelhoRel[]> {
  const linhas = await tx<AparelhoRel[]>`
    select i.id, m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as descricao, coalesce(i.imei1, i.serial) as imei, i.condicao, i.status,
           (i.custo + i.custo_extra)::int as custo, i.preco::int as preco,
           (${hoje}::date - (i.criado_em at time zone 'America/Sao_Paulo')::date)::int as dias
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.status in ('disponivel', 'reservado', 'em_revisao', 'em_conserto')
     order by dias desc limit 2000`;
  return [...linhas];
}

export interface TecnicoRel { tecnico: string; entregues: number; faturado: Centavos; custo: Centavos; lucro: Centavos; abertas: number }

export async function relatorioOs(tx: Transacao, p: Periodo): Promise<TecnicoRel[]> {
  const linhas = await tx<TecnicoRel[]>`
    select coalesce(u.nome, 'Sem técnico') as tecnico,
           count(*) filter (where o.status = 'entregue' and (o.entregue_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date)::int as entregues,
           coalesce(sum(v.total) filter (where o.status = 'entregue' and (o.entregue_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date), 0)::bigint::int as faturado,
           coalesce(sum(v.custo + v.taxas) filter (where o.status = 'entregue' and (o.entregue_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date), 0)::bigint::int as custo,
           0 as lucro,
           count(*) filter (where o.status not in ('entregue', 'sem_conserto', 'cancelada'))::int as abertas
      from os o left join usuario u on u.empresa_id = o.empresa_id and u.id = o.tecnico_id
      left join venda v on v.empresa_id = o.empresa_id and v.id = o.venda_id
     group by 1 order by 3 desc, 1`;
  return linhas.map((l) => ({ ...l, lucro: l.faturado - l.custo })).filter((l) => l.entregues > 0 || l.abertas > 0);
}

export interface ParcelaRel { cliente: string; whatsapp: string | null; descricao: string; vencimento: string; falta: Centavos; vencida: boolean }

export async function relatorioCrediario(tx: Transacao, hoje: string): Promise<ParcelaRel[]> {
  const linhas = await tx<ParcelaRel[]>`
    select p.nome as cliente, p.whatsapp, l.descricao, to_char(l.vencimento, 'DD/MM/YYYY') as vencimento,
           (l.valor - l.valor_pago)::int as falta, (l.vencimento < ${hoje}::date) as vencida
      from lancamento l join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where l.crediario and l.pago_em is null and l.cancelado_em is null
     order by l.vencimento, p.nome limit 2000`;
  return [...linhas];
}

export interface LinhaComissao { tipo: 'venda' | 'os'; id: string; numero: number; data: string; pessoa: string; base: Centavos; bps: number; comissao: Centavos }
export interface RelatorioComissao { pessoas: PessoaComissao[]; linhas: LinhaComissao[]; total: Centavos }

/**
 * Comissão do período: vendas concluídas (pelo dia da venda, com o percentual
 * gravado nela) e OS entregues (pelo dia da entrega, sobre a soma das linhas
 * de serviço da venda da OS, já com o desconto rateado).
 */
export async function relatorioComissao(tx: Transacao, p: Periodo): Promise<RelatorioComissao> {
  const vendas = await tx<{ id: string; numero: number; data: string; pessoaId: string; pessoa: string; total: number; custo: number; taxas: number; bps: number; base: BaseComissao }[]>`
    select v.id, v.numero::int as numero, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as data,
           v.vendedor_id as "pessoaId", u.nome as pessoa, (v.total - dv.valor)::int as total, (v.custo - dv.custo)::int as custo, v.taxas::int as taxas,
           v.comissao_bps as bps, v.comissao_base as base
      from venda v join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
      cross join lateral (select coalesce(sum(d.valor), 0) as valor, coalesce(sum(d.custo), 0) as custo from devolucao d where d.empresa_id = v.empresa_id and d.venda_id = v.id) dv
     where v.status = 'concluida' and v.comissao_bps > 0
       and (v.criado_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date
     order by v.criado_em limit 5000`;
  const servicos = await tx<{ id: string; numero: number; data: string; pessoaId: string; pessoa: string; servicos: number; bps: number }[]>`
    select o.id, o.numero::int as numero, to_char(o.entregue_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as data,
           o.comissao_tecnico_id as "pessoaId", u.nome as pessoa, o.comissao_tecnico_bps as bps,
           coalesce((select sum(i.total) from venda_item i
                      where i.empresa_id = o.empresa_id and i.venda_id = o.venda_id and i.item_id is null and i.produto_id is null), 0)::bigint::int as servicos
      from os o join usuario u on u.empresa_id = o.empresa_id and u.id = o.comissao_tecnico_id
     where o.status = 'entregue' and o.comissao_tecnico_bps > 0
       and (o.entregue_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date
     order by o.entregue_em limit 5000`;
  const pessoas = resumirComissoes(vendas, servicos);
  const linhas: LinhaComissao[] = [
    ...vendas.map((v) => ({ tipo: 'venda' as const, id: v.id, numero: v.numero, data: v.data, pessoa: v.pessoa, base: baseDaVenda(v), bps: v.bps, comissao: comissaoDaVenda(v) })),
    ...servicos.map((o) => ({ tipo: 'os' as const, id: o.id, numero: o.numero, data: o.data, pessoa: o.pessoa, base: o.servicos, bps: o.bps, comissao: percentualDe(o.servicos, o.bps) })),
  ];
  return { pessoas, linhas, total: pessoas.reduce((a, x) => a + x.total, 0) };
}

export interface PainelRelatorios {
  /** null: a pessoa não vê faturamento. */
  vendas: { qtd: number; total: Centavos; porForma: { forma: string; total: Centavos }[]; porVendedor: { nome: string; qtd: number; total: Centavos }[] } | null;
  /** null: a pessoa não vê custo e lucro. */
  margens: MargemDoTipo[] | null;
  os: { abertas: number; prontas: number } | null;
  estoque: { aparelhos: number; parados: number } | null;
  crediario: { aberto: Centavos; vencido: Centavos } | null;
}

/** Dias para o aparelho contar como parado no painel (mesma faixa do relatório de estoque). */
const DIAS_PARADO = 90;

/**
 * Painel da loja: só números que o sistema registra, cada bloco consultado
 * só com a permissão de ver. Mesmas contas do relatório de vendas: venda
 * concluída, devolução abatida.
 */
export async function lerPainelRelatorios(tx: Transacao, p: Periodo, permissoes: readonly string[], hoje: string): Promise<PainelRelatorios> {
  const verTotal = pode(permissoes, 'dados.faturamento');
  const verLucro = verTotal && pode(permissoes, 'dados.custo_lucro');
  let vendas: PainelRelatorios['vendas'] = null;
  if (verTotal) {
    const porVendedor = await tx<{ nome: string; qtd: number; total: number }[]>`
      select coalesce(u.nome, 'Sem vendedor') as nome, count(*)::int as qtd, sum(v.total - dv.valor)::bigint::int as total
        from venda v left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
        cross join lateral (select coalesce(sum(d.valor), 0) as valor from devolucao d where d.empresa_id = v.empresa_id and d.venda_id = v.id) dv
       where v.status = 'concluida' and (v.criado_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date
       group by 1 order by 3 desc, 1`;
    const porForma = await tx<{ forma: string; total: number }[]>`
      select pg.forma, sum(pg.valor)::bigint::int as total
        from venda_pagamento pg join venda v on v.empresa_id = pg.empresa_id and v.id = pg.venda_id
       where v.status = 'concluida' and (v.criado_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date
       group by pg.forma order by 2 desc, 1`;
    vendas = {
      qtd: porVendedor.reduce((a, x) => a + x.qtd, 0), total: porVendedor.reduce((a, x) => a + x.total, 0),
      porForma: [...porForma], porVendedor: [...porVendedor],
    };
  }
  let margens: MargemDoTipo[] | null = null;
  if (verLucro) {
    const linhas = await tx<VendidoPorTipo[]>`
      select case when i.item_id is not null then 'aparelho' when i.produto_id is not null then 'produto' else 'servico' end as tipo,
             sum(i.total - di.valor)::bigint::int as total, sum(i.custo_unitario * i.quantidade - di.custo)::bigint::int as custo
        from venda_item i join venda v on v.empresa_id = i.empresa_id and v.id = i.venda_id
        cross join lateral (select coalesce(sum(d.valor), 0) as valor, coalesce(sum(d.custo), 0) as custo
                              from devolucao_item d where d.empresa_id = i.empresa_id and d.venda_item_id = i.id) di
       where v.status = 'concluida' and (v.criado_em at time zone 'America/Sao_Paulo')::date between ${p.de}::date and ${p.ate}::date
       group by 1`;
    margens = margemPorTipo(linhas);
  }
  const [os] = pode(permissoes, 'os.ver') ? await tx<{ abertas: number; prontas: number }[]>`
    select count(*) filter (where status not in ('entregue', 'sem_conserto', 'cancelada'))::int as abertas, count(*) filter (where status = 'pronto')::int as prontas from os` : [];
  const [estoque] = pode(permissoes, 'estoque.ver') ? await tx<{ aparelhos: number; parados: number }[]>`
    select count(*)::int as aparelhos,
           count(*) filter (where ${hoje}::date - (criado_em at time zone 'America/Sao_Paulo')::date >= ${DIAS_PARADO}::int)::int as parados
      from item_serializado where status in ('disponivel', 'reservado', 'em_revisao', 'em_conserto')` : [];
  const [crediario] = pode(permissoes, 'financeiro.ver') ? await tx<{ aberto: number; vencido: number }[]>`
    select coalesce(sum(valor - valor_pago), 0)::bigint::int as aberto,
           coalesce(sum(valor - valor_pago) filter (where vencimento < ${hoje}::date), 0)::bigint::int as vencido
      from lancamento where crediario and pago_em is null and cancelado_em is null` : [];
  return { vendas, margens, os: os ?? null, estoque: estoque ?? null, crediario: crediario ?? null };
}
