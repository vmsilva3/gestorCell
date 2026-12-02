// Consulta da lista do Estoque. Recebe a transação aberta por comEmpresa
// (a RLS já limita à empresa da sessão); não importa o banco direto.
import { DIAS_PARADO_INICIO, hojeNoFuso, margemBps, markupBps, STATUS_EM_ESTOQUE, type StatusItem } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { POR_PAGINA, SITUACOES, type FiltrosEstoque } from './filtros.ts';

export interface AparelhoNaLista {
  id: string;
  modelo: string;
  capacidadeGb: number | null;
  cor: string | null;
  imei1: string | null;
  serial: string | null;
  condicao: string;
  bateria: number | null;
  fornecedor: string | null;
  /** Custo + custo extra rateado. null quando o perfil não pode ver custo. */
  custoTotal: number | null;
  preco: number | null;
  status: StatusItem;
  exemplo: boolean;
  marcadores: string[];
}

export interface ResumoEstoque {
  disponiveis: number;
  emEstoque: number;
  /** Só com permissão de ver custo. */
  valorCusto: number | null;
  valorVenda: number;
  /** Margem sobre o preço dos aparelhos em estoque com preço. Só com permissão. */
  margemMediaBps: number | null;
  /** Markup (lucro sobre o custo) dos aparelhos em estoque com preço. Só com permissão. */
  markupMedioBps: number | null;
}

export interface ResultadoEstoque {
  itens: AparelhoNaLista[];
  total: number;
  resumo: ResumoEstoque;
}

export async function consultarEstoque(tx: Transacao, f: FiltrosEstoque, verCusto: boolean): Promise<ResultadoEstoque> {
  const status = [...SITUACOES[f.situacao].status];
  const b = f.busca;
  const filtroBusca =
    b.tipo === 'numero'
      ? tx`and (i.imei1 like ${`%${b.valor}%`} or i.imei2 like ${`%${b.valor}%`} or i.serial like ${`%${b.valor}%`})`
      : b.tipo === 'texto'
        ? tx`and (m.nome ilike ${b.padraoLike} or m.cor ilike ${b.padraoLike} or p.nome ilike ${b.padraoLike}
                  or i.serial like ${b.serial} or exists (select 1 from unnest(i.marcadores) mk where mk ilike ${b.padraoLike}))`
        : tx``;
  const soParados = f.situacao === 'parados'
    ? tx`and ${hojeNoFuso()}::date - (i.criado_em at time zone 'America/Sao_Paulo')::date > ${DIAS_PARADO_INICIO}::int`
    : tx``;

  const linhas = await tx<(Omit<AparelhoNaLista, 'custoTotal'> & { custoTotal: number; total: number })[]>`
    select i.id, m.nome as modelo, m.capacidade_gb as "capacidadeGb", m.cor, i.imei1, i.serial, i.condicao,
           i.bateria, p.nome as fornecedor, (i.custo + i.custo_extra) as "custoTotal", i.preco, i.status, i.exemplo, i.marcadores,
           count(*) over ()::int as total
      from item_serializado i
      join modelo m on m.id = i.modelo_id
      left join entrada e on e.empresa_id = i.empresa_id and e.id = i.entrada_id
      left join pessoa p on p.empresa_id = e.empresa_id and p.id = e.fornecedor_id
     where i.status = any(${status}) ${filtroBusca} ${soParados}
     order by i.criado_em desc, i.id
     limit ${POR_PAGINA} offset ${(f.pagina - 1) * POR_PAGINA}`;

  const [r] = await tx<{ disponiveis: number; emEstoque: number; custo: number; venda: number; custoComPreco: number }[]>`
    select count(*) filter (where status = 'disponivel')::int as disponiveis,
           count(*)::int as "emEstoque",
           coalesce(sum(custo + custo_extra), 0)::bigint as custo,
           coalesce(sum(preco), 0)::bigint as venda,
           coalesce(sum(custo + custo_extra) filter (where preco is not null), 0)::bigint as "custoComPreco"
      from item_serializado
     where status = any(${[...STATUS_EM_ESTOQUE]})`;
  const resumoBanco = r ?? { disponiveis: 0, emEstoque: 0, custo: 0, venda: 0, custoComPreco: 0 };

  return {
    total: linhas[0]?.total ?? 0,
    itens: linhas.map(({ total: _total, custoTotal, ...resto }) => ({ ...resto, custoTotal: verCusto ? custoTotal : null })),
    resumo: {
      disponiveis: resumoBanco.disponiveis,
      emEstoque: resumoBanco.emEstoque,
      valorCusto: verCusto ? resumoBanco.custo : null,
      valorVenda: resumoBanco.venda,
      margemMediaBps: verCusto && resumoBanco.venda > 0 ? margemBps(resumoBanco.venda, resumoBanco.custoComPreco) : null,
      markupMedioBps: verCusto && resumoBanco.venda > 0 ? markupBps(resumoBanco.venda, resumoBanco.custoComPreco) : null,
    },
  };
}
