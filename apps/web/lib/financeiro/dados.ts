// Contas a pagar e a receber, na transação do comEmpresa.
import { randomUUID } from 'node:crypto';
import { ErroDominio, ocorrencias, vencimentosDoFiltro, type Centavos, type FiltroContas, type Natureza, type OrigemLancamento, type Repeticao, type TipoLancamento } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';
import { pessoaDaConta, type PessoaInformada } from '../fornecedores/dados.ts';
import type { AbaContas, TotalContas } from './filtros.ts';
import { mudancasDaConta, type ContaDigitada } from './edicao.ts';

export interface Quem { empresaId: string; usuarioId: string }
const UUID = /^[0-9a-f-]{36}$/i;

/** Quantas contas a tela mostra de uma vez; a contagem e o total são do filtro inteiro. */
export const MAX_CONTAS = 300;

export interface ContaNaLista {
  id: string; tipo: TipoLancamento; descricao: string; categoria: string | null; natureza: Natureza | null;
  pessoa: string | null; whatsapp: string | null; valor: Centavos; valorPago: Centavos; vencimento: string; pagoEm: string | null;
  canceladoEm: string | null; origem: OrigemLancamento; parcela: number | null; parcelas: number | null;
  observacao: string | null; pessoaId: string | null; crediario: boolean; grupoId: string | null;
}

/** A lista e o total saem do mesmo filtro. Paga só entra em "Pagas"; cancelada fica fora das contas em aberto. */
function filtroDaLista(tx: Transacao, aba: AbaContas, filtro: FiltroContas, hoje: string, busca: string) {
  const b = busca.trim().slice(0, 80);
  const padrao = b ? `%${escaparLike(b)}%` : null;
  const tipo: TipoLancamento = aba === 'pagar' ? 'pagar' : 'receber';
  const { de, ate } = vencimentosDoFiltro(filtro, hoje);
  return tx`
      from lancamento l left join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where l.tipo = ${tipo}
       and (${aba} = 'pagar' or l.crediario = (${aba} = 'crediario'))
       and (${padrao}::text is null or l.descricao ilike ${padrao} or l.categoria ilike ${padrao} or p.nome ilike ${padrao})
       and case when ${filtro} = 'pagas' then l.pago_em is not null else l.pago_em is null and l.cancelado_em is null end
       and (${de}::date is null or l.vencimento >= ${de}::date)
       and (${ate}::date is null or l.vencimento <= ${ate}::date)`;
}

export async function listarContas(tx: Transacao, aba: AbaContas, filtro: FiltroContas, hoje: string, busca: string): Promise<ContaNaLista[]> {
  const linhas = await tx<ContaNaLista[]>`
    select l.id, l.tipo, l.descricao, l.categoria, l.natureza, p.nome as pessoa, p.whatsapp, l.valor::int as valor, l.valor_pago::int as "valorPago",
           to_char(l.vencimento, 'YYYY-MM-DD') as vencimento, to_char(l.pago_em, 'YYYY-MM-DD') as "pagoEm",
           l.cancelado_em::text as "canceladoEm", l.origem, l.parcela, l.parcelas,
           l.observacao, l.pessoa_id as "pessoaId", l.crediario, l.grupo_id as "grupoId"
    ${filtroDaLista(tx, aba, filtro, hoje, busca)}
     order by case when ${filtro} = 'pagas' then l.pago_em end desc nulls last, l.vencimento, l.criado_em
     limit ${MAX_CONTAS}`;
  return [...linhas];
}

/** Quantidade e total do filtro inteiro. Em aberto soma só o que falta, como os cartões; em "Pagas", o valor da conta. */
export async function totalDasContas(tx: Transacao, aba: AbaContas, filtro: FiltroContas, hoje: string, busca: string): Promise<TotalContas> {
  const [r] = await tx<TotalContas[]>`
    select count(*)::int as quantidade,
           coalesce(sum(case when ${filtro} = 'pagas' then l.valor else l.valor - l.valor_pago end), 0)::bigint::int as total
    ${filtroDaLista(tx, aba, filtro, hoje, busca)}`;
  return { ...r! };
}

export interface ResumoFinanceiro {
  aReceber: Centavos; aPagar: Centavos; taxasMes: Centavos;
  /** quanto de cada total já venceu */
  receberVencido: Centavos; pagarVencido: Centavos;
}

/**
 * Cartões do protótipo: o que falta receber e pagar até 30 dias à frente (o
 * vencido entra, porque ainda falta) e as taxas de cartão das vendas do mês.
 */
export async function resumoFinanceiro(tx: Transacao, hoje: string): Promise<ResumoFinanceiro> {
  const [r] = await tx<ResumoFinanceiro[]>`
    select coalesce(sum(valor - valor_pago) filter (where tipo = 'receber'), 0)::bigint::int as "aReceber",
           coalesce(sum(valor - valor_pago) filter (where tipo = 'pagar'), 0)::bigint::int as "aPagar",
           coalesce(sum(valor - valor_pago) filter (where tipo = 'receber' and vencimento < ${hoje}::date), 0)::bigint::int as "receberVencido",
           coalesce(sum(valor - valor_pago) filter (where tipo = 'pagar' and vencimento < ${hoje}::date), 0)::bigint::int as "pagarVencido",
           (select coalesce(sum(v.taxas), 0)::bigint::int from venda v
             where v.status = 'concluida'
               and date_trunc('month', (v.criado_em at time zone 'America/Sao_Paulo')::date) = date_trunc('month', ${hoje}::date)) as "taxasMes"
      from lancamento where pago_em is null and cancelado_em is null and vencimento <= ${vencimentosDoFiltro('proximos', hoje).ate}::date`;
  return r!;
}

export interface MovimentoContador {
  data: string; tipo: TipoLancamento; descricao: string; categoria: string | null; natureza: Natureza | null;
  pessoa: string | null; documento: string | null; vencimento: string; valor: Centavos;
}

/**
 * Exportar para o contador: cada pagamento e recebimento do período. Vem das
 * baixas e, para a conta que já nasceu paga (entrada paga na hora, ou paga
 * antes de existir a baixa), da data em que foi paga. Dado de exemplo não sai.
 * CNPJ só de empresa (CPF de cliente não sai).
 */
export async function movimentosDoPeriodo(tx: Transacao, de: string, ate: string): Promise<MovimentoContador[]> {
  const linhas = await tx<MovimentoContador[]>`
    with mov as (
      select b.lancamento_id, b.data, b.valor, lpad(b.id::text, 20, '0') as ordem
        from lancamento_baixa b
       where b.data between ${de}::date and ${ate}::date
      union all
      select l.id, l.pago_em, l.valor, 'z' || l.id::text
        from lancamento l
       where l.pago_em between ${de}::date and ${ate}::date
         and not exists (select 1 from lancamento_baixa b where b.empresa_id = l.empresa_id and b.lancamento_id = l.id)
    )
    select to_char(m.data, 'DD/MM/YYYY') as data, l.tipo, l.descricao, l.categoria, l.natureza, p.nome as pessoa,
           case when p.tipo_pessoa = 'PJ' then p.documento end as documento,
           to_char(l.vencimento, 'DD/MM/YYYY') as vencimento, m.valor::int as valor
      from mov m
      join lancamento l on l.id = m.lancamento_id
      left join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where not l.exemplo
     order by m.data, l.criado_em, m.ordem limit 10000`;
  return [...linhas];
}

export interface NovaConta {
  tipo: TipoLancamento; descricao: string; categoria: string | null; natureza: Natureza | null;
  valor: Centavos; vencimento: string; repeticao: Repeticao; observacao: string | null;
  /** Fornecedor (a pagar) ou cliente (a receber); opcional. */
  pessoa?: PessoaInformada | null;
}

/** Grava a conta (ou as parcelas/meses) numa transação só. */
export async function criarContas(tx: Transacao, n: NovaConta, q: Quem): Promise<number> {
  const descricao = n.descricao.replace(/\s+/g, ' ').trim();
  if (descricao.length < 2 || descricao.length > 150) throw new ErroDominio('DESCRICAO_INVALIDA', 'Descreva a conta (2 a 150 letras).');
  const lista = ocorrencias(n.valor, n.vencimento, n.repeticao);
  const grupo = lista.length > 1 ? randomUUID() : null;
  const pessoaId = await pessoaDaConta(tx, n.tipo, n.pessoa ?? null, q.empresaId);
  for (const o of lista) {
    await tx`insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, categoria, natureza, grupo_id, parcela, parcelas, observacao, pessoa_id)
             values (${q.empresaId}, ${n.tipo}, ${lista.length > 1 ? `${descricao} (${o.parcela}/${o.de})` : descricao}, ${o.valor}, ${o.vencimento},
                     'manual', ${n.categoria}, ${n.natureza}, ${grupo}, ${lista.length > 1 ? o.parcela : null}, ${lista.length > 1 ? o.de : null}, ${n.observacao}, ${pessoaId})`;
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

/**
 * Grava só o que mudou na conta (e, se pedido, nas próximas parcelas ou meses
 * em aberto). O banco confere de novo o que cada conta deixa mudar e registra
 * o antes e o depois. Devolve quantas contas mudaram.
 */
export async function editarConta(tx: Transacao, id: string, d: ContaDigitada, proximas: boolean, q: Quem): Promise<number> {
  if (!UUID.test(id)) throw new ErroDominio('LANCAMENTO_NAO_ENCONTRADO', 'Conta não encontrada.');
  const [atual] = await tx<(Parameters<typeof mudancasDaConta>[0] & { tipo: TipoLancamento })[]>`
    select l.tipo, l.descricao, l.valor::int as valor, to_char(l.vencimento, 'YYYY-MM-DD') as vencimento, l.categoria, l.natureza,
           l.observacao, p.nome as pessoa, l.pessoa_id as "pessoaId", l.grupo_id as "grupoId", l.parcela, l.parcelas
      from lancamento l left join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where l.id = ${id}`;
  if (!atual) throw new ErroDominio('LANCAMENTO_NAO_ENCONTRADO', 'Conta não encontrada.');
  const { mudancas, pessoa } = mudancasDaConta(atual, d);
  if (pessoa) {
    const pessoaId = await pessoaDaConta(tx, atual.tipo, pessoa, q.empresaId);
    if (pessoaId !== atual.pessoaId) mudancas.pessoa_id = pessoaId;
  }
  if (Object.keys(mudancas).length === 0) return 0;
  const [r] = await tx<{ n: number }[]>`select editar_lancamento(${id}, ${tx.json(mudancas)}, ${proximas}) as n`;
  return r?.n ?? 0;
}
