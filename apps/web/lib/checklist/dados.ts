// Checklist de entrada e margens-alvo da loja, na transação do comEmpresa.
// O banco guarda só o que a loja mudou; o core monta o resto (padrões).
import {
  chaveDoItemNovo, conferirAjusteChecklist, conferirMargemAlvo, ErroDominio, montarChecklist, montarMargensAlvo, CATEGORIAS_MARGEM,
  type AjusteChecklist, type ItemChecklist, type MargensAlvo, type UsoChecklist,
} from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

export interface Quem { empresaId: string; usuarioId: string }

async function lerAjustes(tx: Transacao): Promise<AjusteChecklist[]> {
  return tx<AjusteChecklist[]>`select uso, chave, rotulo, obrigatorio, ativo from checklist_item`;
}

/** Checklist inteiro da loja (também os desligados, para mostrar registros antigos). */
export async function checklistDaLoja(tx: Transacao, uso: UsoChecklist): Promise<ItemChecklist[]> {
  return montarChecklist(uso, await lerAjustes(tx));
}

export async function checklistsDaLoja(tx: Transacao): Promise<Record<UsoChecklist, ItemChecklist[]>> {
  const a = await lerAjustes(tx);
  return { troca: montarChecklist('troca', a), os: montarChecklist('os', a) };
}

async function auditar(tx: Transacao, q: Quem, acao: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${acao}, 'checklist_item', null, ${tx.json(dados as never)})`;
}

export async function adicionarItemChecklist(tx: Transacao, uso: UsoChecklist, rotulo: string, q: Quem): Promise<void> {
  // trava a loja enquanto escolhe a chave nova (duas pessoas ao mesmo tempo)
  await tx`select pg_advisory_xact_lock(hashtext('checklist_item:' || ${q.empresaId}))`;
  const chave = chaveDoItemNovo(uso, await lerAjustes(tx), rotulo);
  await tx`insert into checklist_item (empresa_id, uso, chave, rotulo) values (${q.empresaId}, ${uso}, ${chave}, ${rotulo})`;
  await auditar(tx, q, 'adicionar', { uso, chave, rotulo });
}

/** Liga, desliga ou muda o obrigatório de um item (padrão ou próprio). */
export async function ajustarItemChecklist(tx: Transacao, uso: UsoChecklist, chave: string, mudanca: { ativo: boolean; obrigatorio: boolean }, q: Quem): Promise<void> {
  conferirAjusteChecklist(uso, chave, mudanca);
  const item = (await checklistDaLoja(tx, uso)).find((i) => i.chave === chave);
  if (!item) throw new ErroDominio('ITEM_NAO_ENCONTRADO', 'Item do checklist não encontrado. Recarregue a página.');
  const obrigatorio = uso === 'troca' && mudanca.obrigatorio;
  if (item.padrao) {
    await tx`insert into checklist_item (empresa_id, uso, chave, obrigatorio, ativo)
             values (${q.empresaId}, ${uso}, ${chave}, ${obrigatorio}, ${mudanca.ativo})
             on conflict (empresa_id, uso, chave) do update set obrigatorio = excluded.obrigatorio, ativo = excluded.ativo`;
  } else {
    await tx`update checklist_item set obrigatorio = ${obrigatorio}, ativo = ${mudanca.ativo} where uso = ${uso} and chave = ${chave}`;
  }
  await auditar(tx, q, 'ajustar', { uso, chave, rotulo: item.rotulo, ativo: mudanca.ativo, obrigatorio });
}

export async function lerMargensAlvo(tx: Transacao): Promise<MargensAlvo> {
  const linhas = await tx<{ categoria: string; margemBps: number }[]>`select categoria, margem_bps as "margemBps" from margem_alvo`;
  return montarMargensAlvo(linhas);
}

export async function salvarMargensAlvo(tx: Transacao, margens: MargensAlvo, q: Quem): Promise<void> {
  const antes = await lerMargensAlvo(tx);
  const mudou: Record<string, { de: number; para: number }> = {};
  for (const c of CATEGORIAS_MARGEM) {
    const bps = conferirMargemAlvo(margens[c]);
    if (bps === antes[c]) continue;
    mudou[c] = { de: antes[c], para: bps };
    await tx`insert into margem_alvo (empresa_id, categoria, margem_bps) values (${q.empresaId}, ${c}, ${bps})
             on conflict (empresa_id, categoria) do update set margem_bps = excluded.margem_bps, atualizado_em = now()`;
  }
  if (Object.keys(mudou).length) {
    await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
             values (${q.empresaId}, ${q.usuarioId}, 'alterar', 'margem_alvo', null, ${tx.json(mudou as never)})`;
  }
}
