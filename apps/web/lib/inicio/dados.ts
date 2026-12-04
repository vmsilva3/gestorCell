// Leitura do Início, na transação do comEmpresa. Cada bloco só consulta o que
// a pessoa pode ver: o que ela não pode nem chega a sair do banco.
import {
  alturasDoGrafico, DIAS_PARADO_INICIO, esperadoDoCaixa, hojeNoFuso, mesAteAgora, pode, resumoDoMes,
  type Centavos, type DiaDeVendas, type ResumoDoMes,
} from '@gestorcell/core';
import { caixaAbertoId, lerCaixa } from '../caixa/dados.ts';
import type { Transacao } from '../db/acesso.ts';
import type { SituacaoLoja, PassoDispensavel } from './passos.ts';

export interface DadosInicio extends SituacaoLoja {
  modelosNoCatalogo: number;
  perfis: number;
  /** Marcas com mais modelos no catálogo (até 4), para "O que já vem pronto". */
  marcas: string[];
  /** Aparelhos, acessórios e clientes de exemplo que ainda estão na loja. */
  exemplos: number;
}

export async function lerDadosInicio(tx: Transacao): Promise<DadosInicio> {
  const [d] = await tx<DadosInicio[]>`
    select
      (select cnpj is not null from empresa) as "temCnpj",
      (select passos_dispensados from empresa) as dispensados,
      (select count(*)::int from item_serializado where not exemplo) as aparelhos,
      (select count(*)::int from usuario where ativo) as "usuariosAtivos",
      (select count(*)::int from maquininha where ativa) as maquininhas,
      (select count(*)::int from pessoa where eh_cliente and not exemplo) as clientes,
      (select count(*)::int from venda) as vendas,
      (select count(*)::int from modelo where ativo) as "modelosNoCatalogo",
      (select count(*)::int from perfil) as perfis,
      coalesce((select array_agg(nome) from (
        select m.nome from marca m join modelo mo on mo.marca_id = m.id where mo.ativo
         group by m.nome order by count(*) desc, m.nome limit 4) t), '{}') as marcas,
      (select count(*)::int from item_serializado where exemplo) + (select count(*)::int from produto where exemplo)
        + (select count(*)::int from pessoa where exemplo and eh_cliente) as exemplos`;
  if (!d) throw new Error('dados do Início não vieram');
  return { ...d, temCnpj: Boolean(d.temCnpj) };
}

/** Marca (ou desmarca) um passo como "não uso"; fica na auditoria. */
export async function dispensarPasso(tx: Transacao, chave: PassoDispensavel, dispensar: boolean, q: { empresaId: string; usuarioId: string }): Promise<void> {
  await tx`select 1 from empresa where id = ${q.empresaId} for update`;
  await tx`update empresa set passos_dispensados = case
             when ${dispensar}::boolean then array_append(array_remove(passos_dispensados, ${chave}::text), ${chave}::text)
             else array_remove(passos_dispensados, ${chave}::text) end
           where id = ${q.empresaId}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${dispensar ? 'dispensar_passo' : 'retomar_passo'}, 'empresa', ${q.empresaId}, ${tx.json({ passo: chave })})`;
}

/** Linhas por tipo de pendência; o resto vira "Ver todas". */
export const LINHAS_POR_TIPO = 3;

export interface ContaPendente { id: string; pessoa: string | null; descricao: string; falta: Centavos; dias: number }
export interface CobrancaPendente { clienteId: string; nome: string; whatsapp: string | null; falta: Centavos; dias: number; parcelas: { vencimento: string; valor: Centavos; parcela: number | null; parcelas: number | null }[] }
export interface OsPronta { id: string; numero: number; aparelho: string; cliente: string; desde: string }
export interface ProdutoBaixo { id: string; nome: string; saldo: number; minimo: number; osNoMes: number }
export interface ComTotal<T> { linhas: T[]; total: number }
export interface Pendencias {
  contas: ComTotal<ContaPendente>;
  cobrancas: ComTotal<CobrancaPendente>;
  osProntas: ComTotal<OsPronta>;
  parados: { qtd: number; custo: Centavos | null; maisAntigo: string; dias: number } | null;
  produtos: ComTotal<ProdutoBaixo>;
}

function comTotal<T extends { total: number }>(linhas: readonly T[]): ComTotal<Omit<T, 'total'>> {
  return { total: linhas[0]?.total ?? 0, linhas: linhas.map(({ total: _t, ...resto }) => resto) };
}

export async function lerPendencias(tx: Transacao, permissoes: readonly string[], hoje: string = hojeNoFuso()): Promise<Pendencias> {
  const financeiro = pode(permissoes, 'financeiro.ver');
  const estoque = pode(permissoes, 'estoque.ver');
  const verCusto = pode(permissoes, 'dados.custo_lucro');
  const vazio = { linhas: [], total: 0 };

  const contas = financeiro ? comTotal([...await tx<(ContaPendente & { total: number })[]>`
    select l.id, p.nome as pessoa, l.descricao, (l.valor - l.valor_pago)::bigint::int as falta, (${hoje}::date - l.vencimento)::int as dias,
           count(*) over ()::int as total
      from lancamento l left join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where l.tipo = 'pagar' and l.pago_em is null and l.cancelado_em is null and not l.exemplo and l.vencimento <= ${hoje}::date
     order by l.vencimento, l.valor desc limit ${LINHAS_POR_TIPO}`]) : vazio;

  const cobrancas = financeiro ? comTotal([...await tx<(CobrancaPendente & { total: number })[]>`
    select p.id as "clienteId", p.nome, p.whatsapp, sum(l.valor - l.valor_pago)::bigint::int as falta, (${hoje}::date - min(l.vencimento))::int as dias,
           jsonb_agg(jsonb_build_object('vencimento', to_char(l.vencimento, 'DD/MM/YYYY'), 'valor', l.valor - l.valor_pago,
                                        'parcela', l.parcela, 'parcelas', l.parcelas) order by l.vencimento) as parcelas,
           count(*) over ()::int as total
      from lancamento l join pessoa p on p.empresa_id = l.empresa_id and p.id = l.pessoa_id
     where l.crediario and l.pago_em is null and l.cancelado_em is null and not l.exemplo and l.vencimento < ${hoje}::date
     group by p.id, p.nome, p.whatsapp order by min(l.vencimento), p.nome limit ${LINHAS_POR_TIPO}`]) : vazio;

  const osProntas = pode(permissoes, 'os.ver') ? comTotal([...await tx<(OsPronta & { total: number })[]>`
    select o.id, o.numero::int as numero, o.aparelho, c.nome as cliente,
           to_char(coalesce((select max(h.criado_em) from os_historico h where h.empresa_id = o.empresa_id and h.os_id = o.id and h.status_para = 'pronto'), o.atualizado_em)
                   at time zone 'America/Sao_Paulo', 'DD/MM') as desde,
           count(*) over ()::int as total
      from os o join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
     where o.status = 'pronto' order by o.atualizado_em limit ${LINHAS_POR_TIPO}`]) : vazio;

  const [parado] = estoque ? await tx<{ qtd: number; custo: number; maisAntigo: string; dias: number }[]>`
    with p as (
      select m.nome, i.custo + i.custo_extra as custo, (${hoje}::date - (i.criado_em at time zone 'America/Sao_Paulo')::date)::int as dias
        from item_serializado i join modelo m on m.id = i.modelo_id
       where i.status = 'disponivel' and not i.exemplo
         and ${hoje}::date - (i.criado_em at time zone 'America/Sao_Paulo')::date > ${DIAS_PARADO_INICIO}::int)
    select count(*)::int as qtd, coalesce(sum(custo), 0)::bigint::int as custo,
           (array_agg(nome order by dias desc, nome))[1] as "maisAntigo", max(dias)::int as dias
      from p having count(*) > 0` : [];

  const produtos = estoque ? comTotal([...await tx<(ProdutoBaixo & { total: number })[]>`
    with b as (
      select p.empresa_id, p.id, p.nome, p.estoque_minimo as minimo,
             coalesce((select sum(s.quantidade) from produto_saldo s where s.empresa_id = p.empresa_id and s.produto_id = p.id), 0)::int as saldo
        from produto p where p.ativo and not p.exemplo and p.estoque_minimo > 0)
    select b.id, b.nome, b.saldo, b.minimo,
           (select count(distinct o.id) from os_orcamento_item oi join os o on o.empresa_id = oi.empresa_id and o.id = oi.os_id
             where oi.empresa_id = b.empresa_id and oi.produto_id = b.id and o.status = 'entregue'
               and date_trunc('month', o.entregue_em at time zone 'America/Sao_Paulo') = date_trunc('month', ${hoje}::date))::int as "osNoMes",
           count(*) over ()::int as total
      from b where b.saldo < b.minimo order by b.saldo - b.minimo, lower(b.nome) limit ${LINHAS_POR_TIPO}`]) : vazio;

  return { contas, cobrancas, osProntas, parados: parado ? { ...parado, custo: verCusto ? parado.custo : null } : null, produtos };
}

export interface PainelInicio {
  hoje: {
    /** null: a pessoa não vê faturamento. */
    total: Centavos | null;
    /** null: a pessoa não vê vendas. */
    qtd: number | null;
    /** null: a pessoa não vê custo e lucro. */
    lucro: Centavos | null;
    /** Dinheiro esperado na gaveta; undefined: a pessoa não usa o caixa; null: caixa fechado. */
    dinheiro: Centavos | null | undefined;
  };
  mes: (ResumoDoMes & { alturas: number[] }) | null;
}

/** Altura máxima das barras do gráfico do mês (protótipo). */
const ALTURA_GRAFICO = 92;

export async function lerPainel(tx: Transacao, permissoes: readonly string[], hoje: string = hojeNoFuso()): Promise<PainelInicio> {
  const verTotal = pode(permissoes, 'dados.faturamento');
  const verLucro = verTotal && pode(permissoes, 'dados.custo_lucro');
  const verQtd = verTotal || pode(permissoes, 'venda.ver');
  let linhas: DiaDeVendas[] = [];
  if (verQtd) {
    const de = verTotal ? mesAteAgora(hoje).anterior.de : hoje;
    // mesma conta do relatório de vendas: devolução abate da venda, lucro já sem custo e taxas
    linhas = [...await tx<DiaDeVendas[]>`
      select to_char(x.dia, 'YYYY-MM-DD') as data, count(*)::int as qtd, sum(x.total)::bigint::int as total, sum(x.lucro)::bigint::int as lucro
        from (select (v.criado_em at time zone 'America/Sao_Paulo')::date as dia, v.total - dv.valor as total,
                     v.total - dv.valor - (v.custo - dv.custo) - v.taxas as lucro
                from venda v
                cross join lateral (select coalesce(sum(d.valor), 0) as valor, coalesce(sum(d.custo), 0) as custo
                                      from devolucao d where d.empresa_id = v.empresa_id and d.venda_id = v.id) dv
               where v.status = 'concluida'
                 and v.criado_em >= (${de}::date)::timestamp at time zone 'America/Sao_Paulo'
                 and v.criado_em < (${hoje}::date + 1)::timestamp at time zone 'America/Sao_Paulo') x
       group by x.dia order by x.dia`];
  }
  const dia = linhas.find((l) => l.data === hoje);

  let dinheiro: Centavos | null | undefined;
  if (pode(permissoes, 'venda.criar')) {
    const id = await caixaAbertoId(tx);
    const caixa = id ? await lerCaixa(tx, id) : null;
    dinheiro = caixa ? esperadoDoCaixa(caixa.movimentos).dinheiro : null;
  }

  let mes: PainelInicio['mes'] = null;
  if (verTotal) {
    const r = resumoDoMes(linhas, hoje);
    mes = { ...r, margemBps: verLucro ? r.margemBps : null, alturas: alturasDoGrafico(r.dias, ALTURA_GRAFICO) };
  }
  return {
    hoje: {
      total: verTotal ? (dia?.total ?? 0) : null,
      qtd: verQtd ? (dia?.qtd ?? 0) : null,
      lucro: verLucro ? (dia?.lucro ?? 0) : null,
      dinheiro,
    },
    mes,
  };
}
