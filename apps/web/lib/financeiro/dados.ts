// Contas a pagar e a receber, na transação do comEmpresa.
import { randomUUID } from 'node:crypto';
import { ErroDominio, ocorrencias, type Centavos, type Natureza, type Repeticao, type TipoLancamento } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';

export interface Quem { empresaId: string; usuarioId: string }
const UUID = /^[0-9a-f-]{36}$/i;

export type FiltroContas = 'abertas' | 'vencidas' | 'semana' | 'mes' | 'pagas';

export interface ContaNaLista {
  id: string; tipo: TipoLancamento; descricao: string; categoria: string | null; natureza: Natureza | null;
  pessoa: string | null; valor: Centavos; valorPago: Centavos; vencimento: string; pagoEm: string | null;
  canceladoEm: string | null; origem: 'manual' | 'entrada' | 'venda' | 'os' | 'migracao'; parcela: number | null; parcelas: number | null;
}

export async function listarContas(tx: Transacao, tipo: TipoLancamento, filtro: FiltroContas, hoje: string, busca: string): Promise<ContaNaLista[]> {
  const b = busca.trim().slice(0, 80);
  const padrao = b ? `%${escaparLike(b)}%` : null;
  const linhas = await tx<ContaNaLista[]>`
    select l.id, l.tipo, l.descricao, l.categoria, l.natureza, p.nome as pessoa, l.valor::int as valor, l.valor_pago::int as "valorPago",
           to_char(l.vencimento, 'YYYY-MM-DD') as vencimento, to_char(l.pago_em, 'YYYY-MM-DD') as "pagoEm",
           l.cancelado_em::text as "canceladoEm", l.origem, l.parcela, l.parcelas
      from lancamento l left join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where l.tipo = ${tipo}
       and (${padrao}::text is null or l.descricao ilike ${padrao} or l.categoria ilike ${padrao} or p.nome ilike ${padrao})
       and case ${filtro}
             when 'pagas' then l.pago_em is not null
             when 'vencidas' then l.pago_em is null and l.cancelado_em is null and l.vencimento < ${hoje}::date
             when 'semana' then l.pago_em is null and l.cancelado_em is null and l.vencimento <= ${hoje}::date + 7
             when 'mes' then l.cancelado_em is null and date_trunc('month', l.vencimento) = date_trunc('month', ${hoje}::date)
             else l.pago_em is null and l.cancelado_em is null
           end
     order by case when ${filtro} = 'pagas' then l.pago_em end desc nulls last, l.vencimento, l.criado_em
     limit 300`;
  return [...linhas];
}

export interface ResumoContas { vencido: Centavos; hoje: Centavos; semana: Centavos; mes: Centavos }

/** O que falta pagar (ou receber) por faixa de vencimento. */
export async function resumoContas(tx: Transacao, tipo: TipoLancamento, hoje: string): Promise<ResumoContas> {
  const [r] = await tx<ResumoContas[]>`
    select coalesce(sum(valor - valor_pago) filter (where vencimento < ${hoje}::date), 0)::bigint::int as vencido,
           coalesce(sum(valor - valor_pago) filter (where vencimento = ${hoje}::date), 0)::bigint::int as hoje,
           coalesce(sum(valor - valor_pago) filter (where vencimento between ${hoje}::date and ${hoje}::date + 7), 0)::bigint::int as semana,
           coalesce(sum(valor - valor_pago) filter (where date_trunc('month', vencimento) = date_trunc('month', ${hoje}::date)), 0)::bigint::int as mes
      from lancamento where tipo = ${tipo} and pago_em is null and cancelado_em is null`;
  return r ?? { vencido: 0, hoje: 0, semana: 0, mes: 0 };
}

export interface NovaConta {
  tipo: TipoLancamento; descricao: string; categoria: string | null; natureza: Natureza | null;
  valor: Centavos; vencimento: string; repeticao: Repeticao; observacao: string | null;
}

/** Grava a conta (ou as parcelas/meses) numa transação só. */
export async function criarContas(tx: Transacao, n: NovaConta, q: Quem): Promise<number> {
  const descricao = n.descricao.replace(/\s+/g, ' ').trim();
  if (descricao.length < 2 || descricao.length > 150) throw new ErroDominio('DESCRICAO_INVALIDA', 'Descreva a conta (2 a 150 letras).');
  const lista = ocorrencias(n.valor, n.vencimento, n.repeticao);
  const grupo = lista.length > 1 ? randomUUID() : null;
  for (const o of lista) {
    await tx`insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, categoria, natureza, grupo_id, parcela, parcelas, observacao)
             values (${q.empresaId}, ${n.tipo}, ${lista.length > 1 ? `${descricao} (${o.parcela}/${o.de})` : descricao}, ${o.valor}, ${o.vencimento},
                     'manual', ${n.categoria}, ${n.natureza}, ${grupo}, ${lista.length > 1 ? o.parcela : null}, ${lista.length > 1 ? o.de : null}, ${n.observacao})`;
  }
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'criar', 'lancamento', ${grupo}, ${tx.json({ tipo: n.tipo, descricao, valor: n.valor, vezes: lista.length })})`;
  return lista.length;
}

export async function faltaDaConta(tx: Transacao, id: string): Promise<Centavos> {
  if (!UUID.test(id)) throw new ErroDominio('LANCAMENTO_NAO_ENCONTRADO', 'Conta não encontrada.');
  const [l] = await tx<{ falta: number }[]>`select (valor - valor_pago)::int as falta from lancamento where id = ${id}`;
  if (!l) throw new ErroDominio('LANCAMENTO_NAO_ENCONTRADO', 'Conta não encontrada.');
  return l.falta;
}

export async function baixarConta(tx: Transacao, id: string, valor: Centavos, data: string, obs: string, contaId: string): Promise<boolean> {
  if (!UUID.test(contaId)) throw new ErroDominio('CONTA_NAO_ENCONTRADA', 'Escolha a conta do dinheiro.');
  const [r] = await tx<{ r: { quitado: boolean } }[]>`select baixar_lancamento(${id}, ${valor}, ${data}::date, ${obs || null}, ${contaId}::uuid) as r`;
  return Boolean(r?.r.quitado);
}

/** Recebimento no balcão: entra no caixa aberto (dinheiro ou Pix) e a conta a receber é baixada. */
export async function receberNoCaixa(tx: Transacao, id: string, valor: Centavos, forma: 'dinheiro' | 'pix', obs: string): Promise<boolean> {
  const [r] = await tx<{ r: { quitado: boolean } }[]>`select receber_no_caixa(${id}, ${valor}, ${forma}, ${obs || null}) as r`;
  return Boolean(r?.r.quitado);
}

export async function cancelarConta(tx: Transacao, id: string): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('LANCAMENTO_NAO_ENCONTRADO', 'Conta não encontrada.');
  await tx`select cancelar_lancamento(${id})`;
}
