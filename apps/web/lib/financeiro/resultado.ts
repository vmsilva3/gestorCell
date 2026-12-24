// Dados do "Quanto sobrou" e do fluxo de caixa, na transação do comEmpresa.
import type { Centavos, ContaPrevista, EntradaDre, Natureza } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

/** Vendas concluídas no período (data de São Paulo), despesas e outras receitas pelo vencimento. */
export async function dadosDre(tx: Transacao, inicio: string, fim: string): Promise<EntradaDre & { qtdVendas: number }> {
  const [v] = await tx<{ vendas: number; custo: number; taxas: number; qtd: number }[]>`
    select coalesce(sum(total), 0)::bigint::int as vendas, coalesce(sum(custo), 0)::bigint::int as custo,
           coalesce(sum(taxas), 0)::bigint::int as taxas, count(*)::int as qtd
      from venda where status = 'concluida'
       and (criado_em at time zone 'America/Sao_Paulo')::date between ${inicio}::date and ${fim}::date`;
  // devolução entra no mês em que aconteceu: tira da venda e o custo do que voltou ao estoque
  const [dv] = await tx<{ valor: number; custo: number }[]>`
    select coalesce(sum(valor), 0)::bigint::int as valor, coalesce(sum(custo), 0)::bigint::int as custo from devolucao
     where (criado_em at time zone 'America/Sao_Paulo')::date between ${inicio}::date and ${fim}::date`;
  // conta ligada a uma venda (brinde, frete) já está no custo dela: aqui entra só o que sobra
  const despesas = await tx<{ categoria: string; natureza: Natureza | null; valor: number }[]>`
    select coalesce(l.categoria, '') as categoria, l.natureza, sum(l.valor - u.usado)::bigint::int as valor
      from lancamento l
      cross join lateral (select coalesce(sum(c.valor), 0)::bigint as usado
                            from venda_custo c join venda v on v.empresa_id = c.empresa_id and v.id = c.venda_id and v.status = 'concluida'
                           where c.empresa_id = l.empresa_id and c.lancamento_id = l.id and c.removido_em is null) u
     where l.tipo = 'pagar' and l.origem <> 'entrada' and l.cancelado_em is null and l.vencimento between ${inicio}::date and ${fim}::date
       and l.valor > u.usado
     group by 1, 2`;
  const [o] = await tx<{ valor: number }[]>`
    select coalesce(sum(valor), 0)::bigint::int as valor from lancamento
     where tipo = 'receber' and origem = 'manual' and not crediario and cancelado_em is null and vencimento between ${inicio}::date and ${fim}::date`;
  return {
    vendas: v?.vendas ?? 0, custo: v?.custo ?? 0, taxas: v?.taxas ?? 0, qtdVendas: v?.qtd ?? 0, despesas: [...despesas], outrasReceitas: o?.valor ?? 0,
    devolucoes: dv?.valor ?? 0, custoDevolvido: dv?.custo ?? 0,
  };
}

/** Saldo de hoje nas contas ativas e o que vence nos próximos 90 dias (e o que já venceu). */
export async function dadosFluxo(tx: Transacao, hoje: string): Promise<{ saldo: Centavos; contas: ContaPrevista[] }> {
  const [s] = await tx<{ saldo: number }[]>`
    select coalesce(sum(m.valor), 0)::bigint::int as saldo
      from conta_movimento m join conta_financeira c on c.empresa_id = m.empresa_id and c.id = m.conta_id where c.ativa`;
  const contas = await tx<ContaPrevista[]>`
    select tipo, (valor - valor_pago)::int as falta, to_char(vencimento, 'YYYY-MM-DD') as vencimento
      from lancamento where pago_em is null and cancelado_em is null and vencimento <= ${hoje}::date + 90`;
  return { saldo: s?.saldo ?? 0, contas: [...contas] };
}
