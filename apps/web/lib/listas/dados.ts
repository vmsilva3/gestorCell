// Listas editáveis da loja, na transação do comEmpresa.
import { ErroDominio, TIPOS_LISTA, type TipoLista } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

export interface ItemLista { id: string; nome: string; ativo: boolean }
export interface Quem { empresaId: string; usuarioId: string }

export async function lerListas(tx: Transacao): Promise<Record<TipoLista, ItemLista[]>> {
  const linhas = await tx<(ItemLista & { tipo: TipoLista })[]>`
    select id, tipo, nome, ativo from lista_opcao order by tipo, ativo desc, ordem, lower(nome)`;
  const r = Object.fromEntries(TIPOS_LISTA.map((t) => [t, [] as ItemLista[]])) as Record<TipoLista, ItemLista[]>;
  for (const { tipo, ...item } of linhas) r[tipo].push(item);
  return r;
}

/** Nomes ativos de uma lista, na ordem da loja (para escolher numa tela). */
export async function opcoesAtivas(tx: Transacao, tipo: TipoLista): Promise<string[]> {
  const linhas = await tx<{ nome: string }[]>`
    select nome from lista_opcao where tipo = ${tipo} and ativo order by ordem, lower(nome)`;
  return linhas.map((l) => l.nome);
}

async function auditar(tx: Transacao, q: Quem, acao: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${acao}, 'lista_opcao', ${id}, ${tx.json(dados as never)})`;
}

export async function adicionarItem(tx: Transacao, tipo: TipoLista, nome: string, q: Quem): Promise<void> {
  const [repetido] = await tx<{ id: string; ativo: boolean }[]>`
    select id, ativo from lista_opcao where tipo = ${tipo} and lower(nome) = lower(${nome})`;
  if (repetido?.ativo) throw new ErroDominio('ITEM_REPETIDO', `"${nome}" já está na lista.`);
  if (repetido) {
    // já existia desativado: volta a valer
    await tx`update lista_opcao set ativo = true where id = ${repetido.id}`;
    await auditar(tx, q, 'reativar', repetido.id, { tipo, nome });
    return;
  }
  const [{ ordem } = { ordem: 1 }] = await tx<{ ordem: number }[]>`
    select coalesce(max(ordem), 0) + 1 as ordem from lista_opcao where tipo = ${tipo}`;
  const [novo] = await tx<{ id: string }[]>`
    insert into lista_opcao (empresa_id, tipo, nome, ordem) values (${q.empresaId}, ${tipo}, ${nome}, ${ordem}) returning id`;
  await auditar(tx, q, 'adicionar', novo?.id ?? '', { tipo, nome });
}

export async function definirAtivoItem(tx: Transacao, id: string, ativo: boolean, q: Quem): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErroDominio('ITEM_NAO_ENCONTRADO', 'Item não encontrado.');
  const [item] = await tx<{ tipo: TipoLista; nome: string; ativo: boolean }[]>`
    select tipo, nome, ativo from lista_opcao where id = ${id} for update`;
  if (!item) throw new ErroDominio('ITEM_NAO_ENCONTRADO', 'Item não encontrado.');
  if (item.ativo === ativo) return;
  if (!ativo) {
    const [{ n } = { n: 0 }] = await tx<{ n: number }[]>`
      select count(*)::int as n from lista_opcao where tipo = ${item.tipo} and ativo`;
    if (n <= 1) throw new ErroDominio('LISTA_VAZIA', 'A lista precisa de pelo menos um item ativo.');
  }
  await tx`update lista_opcao set ativo = ${ativo} where id = ${id}`;
  await auditar(tx, q, ativo ? 'reativar' : 'desativar', id, { tipo: item.tipo, nome: item.nome });
}
