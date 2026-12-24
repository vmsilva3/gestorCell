// Consulta da lista do Estoque. Recebe a transação aberta por comEmpresa
// (a RLS já limita à empresa da sessão); não importa o banco direto.
import { DIAS_PARADO_INICIO, hojeNoFuso, margemBps, markupBps, MAX_MUDAR_PRECOS, STATUS_EM_ESTOQUE, type StatusItem } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { nomeAparelho } from '../formato.ts';
import type { AparelhoParaMudar } from './precos.ts';
import { POR_PAGINA, SITUACOES, type ContagemEstoque, type FiltrosEstoque } from './filtros.ts';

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
  /** Dias desde a entrada, pela data de São Paulo. */
  dias: number;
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
  contagem: ContagemEstoque;
  resumo: ResumoEstoque;
}

const diasNoEstoque = (tx: Transacao) => tx`(${hojeNoFuso()}::date - (i.criado_em at time zone 'America/Sao_Paulo')::date)`;

/** As condições dos filtros. Preço e bateria vêm separados para contar quem ficou de fora por falta de informação. */
function condicoesDoFiltro(tx: Transacao, f: FiltrosEstoque) {
  const b = f.busca;
  const busca =
    b.tipo === 'numero'
      ? tx`and (i.imei1 like ${`%${b.valor}%`} or i.imei2 like ${`%${b.valor}%`} or i.serial like ${`%${b.valor}%`})`
      : b.tipo === 'texto'
        ? tx`and (m.nome ilike ${b.padraoLike} or m.cor ilike ${b.padraoLike} or p.nome ilike ${b.padraoLike}
                  or i.serial like ${b.serial} or exists (select 1 from unnest(i.marcadores) mk where mk ilike ${b.padraoLike}))`
        : tx``;
  const soParados = f.situacao === 'parados' ? tx`and ${diasNoEstoque(tx)} > ${DIAS_PARADO_INICIO}::int` : tx``;
  const condicao = f.condicoes.length ? tx`and i.condicao = any(${f.condicoes})` : tx``;
  return {
    base: tx`
      from item_serializado i
      join modelo m on m.id = i.modelo_id
      left join entrada e on e.empresa_id = i.empresa_id and e.id = i.entrada_id
      left join pessoa p on p.empresa_id = e.empresa_id and p.id = e.fornecedor_id
     where i.status = any(${[...SITUACOES[f.situacao].status]}) ${busca} ${soParados} ${condicao}`,
    // comparação com nulo não é verdadeira: sem preço fica de fora
    preco: tx`(${f.precoDe}::bigint is null or i.preco >= ${f.precoDe}::bigint) and (${f.precoAte}::bigint is null or i.preco <= ${f.precoAte}::bigint)`,
    bateria: tx`(${f.bateriaMin}::int is null or i.bateria >= ${f.bateriaMin}::int or (i.bateria is null and i.condicao = 'lacrado'))`,
  };
}

/** Quantos aparelhos o filtro mostra, sobre o estoque inteiro ("Ver 8 aparelhos"). */
export async function contarEstoque(tx: Transacao, f: FiltrosEstoque): Promise<ContagemEstoque> {
  const { base, preco, bateria } = condicoesDoFiltro(tx, f);
  const comPreco = f.precoDe !== null || f.precoAte !== null;
  const [c] = await tx<ContagemEstoque[]>`
    select count(*) filter (where ${preco} and ${bateria})::int as total,
           count(*) filter (where ${comPreco}::boolean and i.preco is null and ${bateria})::int as "semPreco",
           count(*) filter (where ${f.bateriaMin !== null}::boolean and i.bateria is null and i.condicao <> 'lacrado' and ${preco})::int as "semBateria"
      ${base}`;
  return c ?? { total: 0, semPreco: 0, semBateria: 0 };
}

function ordenacao(tx: Transacao, f: FiltrosEstoque) {
  switch (f.ordem) {
    case 'parado': return tx`i.criado_em, i.id`;
    case 'menor_preco': return tx`i.preco asc nulls last, i.criado_em desc, i.id`;
    case 'maior_preco': return tx`i.preco desc nulls last, i.criado_em desc, i.id`;
    case 'novo': return tx`i.criado_em desc, i.id`;
  }
}

export async function consultarEstoque(tx: Transacao, f: FiltrosEstoque, verCusto: boolean): Promise<ResultadoEstoque> {
  const { base, preco, bateria } = condicoesDoFiltro(tx, f);
  const contagem = await contarEstoque(tx, f);
  const linhas = await tx<(Omit<AparelhoNaLista, 'custoTotal'> & { custoTotal: number })[]>`
    select i.id, m.nome as modelo, m.capacidade_gb as "capacidadeGb", m.cor, i.imei1, i.serial, i.condicao,
           i.bateria, p.nome as fornecedor, (i.custo + i.custo_extra) as "custoTotal", i.preco, i.status, i.exemplo, i.marcadores,
           ${diasNoEstoque(tx)}::int as dias
      ${base} and ${preco} and ${bateria}
     order by ${ordenacao(tx, f)}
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
    total: contagem.total,
    contagem,
    itens: linhas.map(({ custoTotal, ...resto }) => ({ ...resto, custoTotal: verCusto ? custoTotal : null })),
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

/** Todos os aparelhos em estoque do filtro, na mesma ordem da lista, para "Mudar preços" (até MAX_MUDAR_PRECOS). */
export async function aparelhosParaMudarPreco(tx: Transacao, f: FiltrosEstoque, verCusto: boolean): Promise<{ aparelhos: AparelhoParaMudar[]; total: number }> {
  const { base, preco, bateria } = condicoesDoFiltro(tx, f);
  const linhas = await tx<{ id: string; modelo: string; capacidadeGb: number | null; cor: string | null; imei1: string | null; serial: string | null;
    condicao: string; preco: number | null; custoTotal: number; total: number }[]>`
    select i.id, m.nome as modelo, m.capacidade_gb as "capacidadeGb", m.cor, i.imei1, i.serial, i.condicao, i.preco,
           (i.custo + i.custo_extra) as "custoTotal", (count(*) over ())::int as total
      ${base} and ${preco} and ${bateria} and i.status = any(${[...STATUS_EM_ESTOQUE]})
     order by ${ordenacao(tx, f)}
     limit ${MAX_MUDAR_PRECOS}`;
  return {
    total: linhas[0]?.total ?? 0,
    aparelhos: linhas.map((l) => ({
      id: l.id, nome: nomeAparelho({ nome: l.modelo, capacidade_gb: l.capacidadeGb, cor: l.cor }), imei1: l.imei1, serial: l.serial,
      condicao: l.condicao, preco: l.preco, custoTotal: verCusto ? l.custoTotal : null,
    })),
  };
}
