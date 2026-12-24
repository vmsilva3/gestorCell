// Custos da venda (brinde, frete), na transação do comEmpresa. Quem grava é o
// banco (0068): soma no custo da venda e liga à conta a pagar.
import { ErroDominio, type Centavos, type CustoVenda, type TipoCustoVenda } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CustoNaVenda {
  id: string;
  tipo: TipoCustoVenda;
  descricao: string;
  valor: Centavos;
  /** Ligado a uma conta a pagar. */
  temConta: boolean;
  quando: string;
  quem: string | null;
  removido: { quando: string; quem: string | null } | null;
}

/** Conta a pagar que ainda tem valor para virar custo de venda. */
export interface ContaParaCusto {
  id: string;
  descricao: string;
  pessoa: string | null;
  vencimento: string;
  /** Valor da conta menos o que já está em outras vendas. */
  livre: Centavos;
}

/** `hoje`: vencimento da conta criada junto (dia da venda). */
export async function adicionarCusto(tx: Transacao, vendaId: string, c: CustoVenda, hoje: string): Promise<string> {
  if (!UUID.test(vendaId)) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
  const [r] = await tx<{ id: string }[]>`
    select adicionar_custo_venda(${vendaId}::uuid, ${c.tipo}, ${c.descricao}, ${c.valor}::bigint,
      ${c.conta === 'ligar' ? c.lancamentoId : null}::uuid, ${c.conta === 'criar' ? hoje : null}::date) as id`;
  return r!.id;
}

export async function gravarCustos(tx: Transacao, vendaId: string, custos: readonly CustoVenda[], hoje: string): Promise<void> {
  for (const c of custos) await adicionarCusto(tx, vendaId, c, hoje);
}

export async function removerCusto(tx: Transacao, vendaId: string, custoId: string): Promise<void> {
  if (!UUID.test(vendaId) || !UUID.test(custoId)) throw new ErroDominio('CUSTO_NAO_ENCONTRADO', 'Este custo não foi encontrado. Atualize a página.');
  await tx`select remover_custo_venda(${vendaId}::uuid, ${custoId}::uuid)`;
}

export async function lerCustos(tx: Transacao, vendaId: string): Promise<CustoNaVenda[]> {
  const linhas = await tx<(Omit<CustoNaVenda, 'removido'> & { removidoEm: string | null; removidoPor: string | null })[]>`
    select c.id, c.tipo, c.descricao, c.valor::int as valor, c.lancamento_id is not null as "temConta",
           to_char(c.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando, u.nome as quem,
           to_char(c.removido_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "removidoEm", ur.nome as "removidoPor"
      from venda_custo c
      left join usuario u on u.empresa_id = c.empresa_id and u.id = c.criado_por
      left join usuario ur on ur.empresa_id = c.empresa_id and ur.id = c.removido_por
     where c.venda_id = ${vendaId} order by c.criado_em, c.id`;
  return linhas.map(({ removidoEm, removidoPor, ...c }) => ({ ...c, removido: removidoEm ? { quando: removidoEm, quem: removidoPor } : null }));
}

/** As lançadas por último primeiro, pagas ou não. Fora: compra de estoque, exemplo e o que vence longe (contas que se repetem). */
export async function contasParaCusto(tx: Transacao, hoje: string): Promise<ContaParaCusto[]> {
  const linhas = await tx<ContaParaCusto[]>`
    select l.id, l.descricao, p.nome as pessoa, to_char(l.vencimento, 'DD/MM/YYYY') as vencimento, (l.valor - u.usado)::int as livre
      from lancamento l
      left join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
      cross join lateral (select coalesce(sum(c.valor), 0)::bigint as usado
                            from venda_custo c join venda v on v.empresa_id = c.empresa_id and v.id = c.venda_id and v.status = 'concluida'
                           where c.empresa_id = l.empresa_id and c.lancamento_id = l.id and c.removido_em is null) u
     where l.tipo = 'pagar' and l.origem in ('manual', 'migracao') and not l.exemplo and l.cancelado_em is null
       and l.vencimento between ${hoje}::date - 90 and ${hoje}::date + 60 and l.valor > u.usado
     order by l.criado_em desc, l.vencimento limit 50`;
  return [...linhas];
}
