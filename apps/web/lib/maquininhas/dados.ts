// Maquininhas, na transação do comEmpresa.
import { ErroDominio } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import type { DadosMaquininha } from './regras.ts';

export interface Quem { empresaId: string; usuarioId: string }

export interface Maquininha extends DadosMaquininha {
  id: string;
  padrao: boolean;
  ativa: boolean;
}

const UUID = /^[0-9a-f-]{36}$/i;

export async function listarMaquininhas(tx: Transacao, soAtivas = false): Promise<Maquininha[]> {
  const linhas = await tx<Maquininha[]>`
    select id, nome, debito_bps as "debitoBps", credito_bps as "creditoBps", prazo_debito_dias as "prazoDebitoDias",
           prazo_credito_dias as "prazoCreditoDias", padrao, ativa
      from maquininha where (not ${soAtivas} or ativa)
     order by ativa desc, padrao desc, lower(nome)`;
  return [...linhas];
}

async function auditar(tx: Transacao, q: Quem, acao: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${acao}, 'maquininha', ${id}, ${tx.json(dados as never)})`;
}

async function nomeLivre(tx: Transacao, nome: string, exceto: string | null) {
  const [outra] = await tx`select 1 from maquininha where lower(nome) = lower(${nome}) and (${exceto}::uuid is null or id <> ${exceto}::uuid)`;
  if (outra) throw new ErroDominio('MAQUININHA_REPETIDA', `Já existe uma maquininha chamada "${nome}".`);
}

/** A primeira maquininha da loja já vira a padrão. */
export async function criarMaquininha(tx: Transacao, d: DadosMaquininha, q: Quem): Promise<string> {
  await nomeLivre(tx, d.nome, null);
  const [{ n } = { n: 0 }] = await tx<{ n: number }[]>`select count(*)::int as n from maquininha where ativa and padrao`;
  const [m] = await tx<{ id: string }[]>`
    insert into maquininha (empresa_id, nome, debito_bps, credito_bps, prazo_debito_dias, prazo_credito_dias, padrao)
    values (${q.empresaId}, ${d.nome}, ${d.debitoBps}, ${d.creditoBps}::integer[], ${d.prazoDebitoDias}, ${d.prazoCreditoDias}, ${n === 0})
    returning id`;
  if (!m) throw new Error('maquininha não foi gravada');
  await auditar(tx, q, 'criar', m.id, { ...d });
  return m.id;
}

export async function editarMaquininha(tx: Transacao, id: string, d: DadosMaquininha, q: Quem): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('MAQUININHA_NAO_ENCONTRADA', 'Maquininha não encontrada.');
  await nomeLivre(tx, d.nome, id);
  const r = await tx`update maquininha set nome = ${d.nome}, debito_bps = ${d.debitoBps}, credito_bps = ${d.creditoBps}::integer[],
                       prazo_debito_dias = ${d.prazoDebitoDias}, prazo_credito_dias = ${d.prazoCreditoDias}
                     where id = ${id}`;
  if (r.count === 0) throw new ErroDominio('MAQUININHA_NAO_ENCONTRADA', 'Maquininha não encontrada.');
  await auditar(tx, q, 'editar', id, { ...d });
}

/** Padrão é a que já vem escolhida na calculadora e no PDV. */
export async function definirPadrao(tx: Transacao, id: string, q: Quem): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('MAQUININHA_NAO_ENCONTRADA', 'Maquininha não encontrada.');
  await tx`update maquininha set padrao = false where padrao and id <> ${id}`;
  const r = await tx`update maquininha set padrao = true where id = ${id} and ativa`;
  if (r.count === 0) throw new ErroDominio('MAQUININHA_NAO_ENCONTRADA', 'Maquininha não encontrada ou desativada.');
  await auditar(tx, q, 'padrao', id, {});
}

/** Desativar esconde das telas novas; pagamentos antigos continuam apontando para ela. */
export async function definirAtiva(tx: Transacao, id: string, ativa: boolean, q: Quem): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('MAQUININHA_NAO_ENCONTRADA', 'Maquininha não encontrada.');
  const r = await tx`update maquininha set ativa = ${ativa}, padrao = case when ${ativa} then padrao else false end where id = ${id}`;
  if (r.count === 0) throw new ErroDominio('MAQUININHA_NAO_ENCONTRADA', 'Maquininha não encontrada.');
  await auditar(tx, q, ativa ? 'ativar' : 'desativar', id, {});
}
