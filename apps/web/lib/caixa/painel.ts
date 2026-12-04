// Números da tela do Caixa (cartões do topo, "Onde está o dinheiro") e o
// resumo do fechamento para o dono, na transação do comEmpresa.
import {
  ErroDominio, lerWhatsapp, textoResumoFechamento, totaisDoDinheiro, type Centavos,
} from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { linkWhatsapp } from '../recibo/regras.ts';
import type { CaixaNaTela, Quem } from './dados.ts';

export interface VendasResumo { quantidade: number; total: Centavos }

/** Vendas concluídas de hoje (horário de Brasília), de qualquer caixa. */
export async function vendasDeHoje(tx: Transacao): Promise<VendasResumo> {
  const [r] = await tx<VendasResumo[]>`
    select count(*)::int as quantidade, coalesce(sum(total), 0)::bigint::int as total
      from venda
     where status = 'concluida'
       and (criado_em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date`;
  return r ?? { quantidade: 0, total: 0 };
}

/** Vendas concluídas feitas com este caixa. */
export async function vendasDoCaixa(tx: Transacao, caixaId: string): Promise<VendasResumo> {
  const [r] = await tx<VendasResumo[]>`
    select count(*)::int as quantidade, coalesce(sum(total), 0)::bigint::int as total
      from venda where caixa_id = ${caixaId} and status = 'concluida'`;
  return r ?? { quantidade: 0, total: 0 };
}

export interface AReceberMaquininha { id: string; nome: string; aReceber: Centavos }

/**
 * O que ainda vai cair de cada maquininha nos próximos 30 dias: líquido (sem a
 * taxa) dos pagamentos em cartão de vendas concluídas com previsão de amanhã
 * até daqui a 30 dias. Maquininha inativa só aparece se ainda tiver a receber.
 */
export async function aReceberDasMaquininhas(tx: Transacao): Promise<AReceberMaquininha[]> {
  const linhas = await tx<(AReceberMaquininha & { ativa: boolean })[]>`
    with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d)
    select m.id, m.nome, m.ativa,
           coalesce((select sum(p.liquido) from venda_pagamento p join venda v on v.empresa_id = p.empresa_id and v.id = p.venda_id
                      where p.empresa_id = m.empresa_id and p.maquininha_id = m.id and v.status = 'concluida'
                        and p.previsao > (select d from hoje) and p.previsao <= (select d from hoje) + 30), 0)::bigint::int as "aReceber"
      from maquininha m
     order by m.padrao desc, m.criado_em`;
  return linhas.filter((l) => l.ativa || l.aReceber > 0).map(({ id, nome, aReceber }) => ({ id, nome, aReceber }));
}

export async function whatsappDono(tx: Transacao): Promise<string | null> {
  const [e] = await tx<{ w: string | null }[]>`select whatsapp_dono as w from empresa`;
  return e?.w ?? null;
}

/** Vazio apaga. Aceita com ou sem o 55 e a máscara; grava só os dígitos com DDD. */
export async function salvarWhatsappDono(tx: Transacao, texto: string, q: Quem): Promise<string | null> {
  const t = texto.trim();
  let numero: string | null = null;
  if (t) {
    try {
      numero = lerWhatsapp(t);
    } catch (e) {
      if (e instanceof ErroDominio) throw new ErroDominio('WHATSAPP_INVALIDO', 'Informe o WhatsApp do dono com DDD, como (11) 98765-4321.');
      throw e;
    }
  }
  await tx`update empresa set whatsapp_dono = ${numero} where id = ${q.empresaId}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'whatsapp_dono', 'empresa', ${q.empresaId}, ${tx.json({ definido: numero !== null })})`;
  return numero;
}

export interface ResumoParaDono { texto: string; link: string; temNumero: boolean }

/** Texto e link do WhatsApp do fechamento (caixa fechado). Sem o número do dono, a pessoa escolhe o contato. */
export async function resumoParaDono(tx: Transacao, caixa: CaixaNaTela): Promise<ResumoParaDono | null> {
  if (caixa.status !== 'fechado' || !caixa.conferencia || !caixa.fechadoEm) return null;
  const [e] = await tx<{ nome: string; w: string | null }[]>`select nome, whatsapp_dono as w from empresa`;
  const texto = textoResumoFechamento({
    loja: e?.nome ?? 'Loja',
    abertoEm: caixa.abertoEm,
    fechadoEm: caixa.fechadoEm,
    fechadoPor: caixa.fechadoPor,
    vendas: await vendasDoCaixa(tx, caixa.id),
    conferencia: { esperado: caixa.esperado, contado: caixa.conferencia.contado, total: caixa.conferencia.diferenca },
    totais: totaisDoDinheiro(caixa.movimentos),
    motivo: caixa.conferencia.motivo,
  });
  return { texto, link: linkWhatsapp(e?.w ?? null, texto), temNumero: Boolean(e?.w) };
}
