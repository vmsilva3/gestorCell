// Consulta da lista de Vendas. Recebe a transação aberta por comEmpresa
// (a RLS já limita à empresa da sessão); não importa o banco direto.
import type { Centavos } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { POR_LOTE, type FiltrosVendas } from './filtros.ts';

export interface VendaNaLista {
  id: string;
  numero: number;
  /** Em Hoje, só a hora; fora do ano atual, com o ano. */
  quando: string;
  cliente: string | null;
  vendedor: string | null;
  /** Valor da venda como foi feita; o que voltou fica em `devolvido`. */
  total: Centavos;
  devolvido: Centavos;
  itens: number;
  status: string;
}

export interface ResultadoVendas {
  vendas: VendaNaLista[];
  /** Sobre o filtro inteiro, contado no banco, não só o que a tela carregou. */
  resumo: {
    concluidas: number;
    canceladas: number;
    /** Concluídas menos o que foi devolvido, como nos relatórios. null sem `dados.faturamento`. */
    total: Centavos | null;
    devolvido: Centavos | null;
  };
  temMais: boolean;
  /** Quem já vendeu na loja, inclusive quem foi desativado. */
  vendedores: { id: string; nome: string }[];
  /** Só na lista vazia importa: a loja nunca vendeu, ou o filtro é que não achou. */
  lojaJaVendeu: boolean;
  /** Os filtros usados de fato (vendedor que não é da loja sai). */
  filtros: FiltrosVendas;
}

export async function consultarVendas(tx: Transacao, pedido: FiltrosVendas, verFaturamento: boolean): Promise<ResultadoVendas> {
  const vendedores = [...await tx<{ id: string; nome: string }[]>`
    select u.id, u.nome from usuario u
     where exists (select 1 from venda v where v.empresa_id = u.empresa_id and v.vendedor_id = u.id)
     order by lower(u.nome), u.id`];
  const filtros = { ...pedido, vendedor: vendedores.some((v) => v.id === pedido.vendedor) ? pedido.vendedor : null };

  const b = filtros.busca;
  // o aparelho vendido e o que entrou na troca
  const peloAparelho = (like: string) => tx`
    v.id in (select x.venda_id
               from (select venda_id, item_id from venda_item union all select venda_id, item_id from venda_troca) x
               join item_serializado i on i.id = x.item_id
              where i.imei1 like ${like} or i.imei2 like ${like} or i.serial like ${like})`;
  const filtroBusca = () => {
    if (b.tipo === 'venda') return tx`and v.numero = ${b.numero}`;
    if (b.tipo === 'numero') return b.imeiLike ? tx`and (v.numero = ${b.numero} or ${peloAparelho(b.imeiLike)})` : tx`and v.numero = ${b.numero}`;
    if (b.tipo === 'texto') return b.serialLike ? tx`and (c.nome ilike ${b.clienteLike} or ${peloAparelho(b.serialLike)})` : tx`and c.nome ilike ${b.clienteLike}`;
    return tx``;
  };
  // limites do dia em São Paulo, sem converter a coluna: o índice por data serve
  const doFiltro = () => tx`
      from venda v
      left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id
      left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
      cross join lateral (select coalesce(sum(d.valor), 0)::bigint as valor from devolucao d where d.empresa_id = v.empresa_id and d.venda_id = v.id) dv
     where true
       ${filtros.datas ? tx`and v.criado_em >= (${filtros.datas.de}::date)::timestamp at time zone 'America/Sao_Paulo'
                            and v.criado_em < (${filtros.datas.ate}::date + 1)::timestamp at time zone 'America/Sao_Paulo'` : tx``}
       ${filtros.vendedor ? tx`and v.vendedor_id = ${filtros.vendedor}` : tx``}
       ${filtros.situacao !== 'todas' ? tx`and v.status = ${filtros.situacao}` : tx``}
       ${filtroBusca()}`;

  const limite = filtros.mostrar * POR_LOTE;
  const linhas = await tx<VendaNaLista[]>`
    select v.id, v.numero::int as numero,
           to_char(v.criado_em at time zone 'America/Sao_Paulo',
                   case when ${filtros.periodo === 'hoje'}::boolean then 'HH24:MI'
                        when extract(year from v.criado_em at time zone 'America/Sao_Paulo') = extract(year from now() at time zone 'America/Sao_Paulo')
                        then 'DD/MM HH24:MI' else 'DD/MM/YYYY HH24:MI' end) as quando,
           c.nome as cliente, u.nome as vendedor, v.total, dv.valor as devolvido, v.status,
           (select count(*)::int from venda_item i where i.empresa_id = v.empresa_id and i.venda_id = v.id) as itens
      ${doFiltro()}
     order by v.criado_em desc, v.numero desc
     limit ${limite}`;
  const [r] = await tx<{ concluidas: number; canceladas: number; total: number; devolvido: number }[]>`
    select count(*) filter (where v.status = 'concluida')::int as concluidas,
           count(*) filter (where v.status = 'cancelada')::int as canceladas,
           coalesce(sum(v.total - dv.valor) filter (where v.status = 'concluida'), 0)::bigint as total,
           coalesce(sum(dv.valor) filter (where v.status = 'concluida'), 0)::bigint as devolvido
      ${doFiltro()}`;
  const resumo = r ?? { concluidas: 0, canceladas: 0, total: 0, devolvido: 0 };
  return {
    vendas: [...linhas],
    resumo: {
      concluidas: resumo.concluidas,
      canceladas: resumo.canceladas,
      total: verFaturamento ? resumo.total : null,
      devolvido: verFaturamento ? resumo.devolvido : null,
    },
    temMais: resumo.concluidas + resumo.canceladas > linhas.length,
    vendedores,
    lojaJaVendeu: linhas.length > 0 || vendedores.length > 0,
    filtros,
  };
}
