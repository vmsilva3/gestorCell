'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { decidirOrcamentoPublico, ErroBancoInesperado } from '@/lib/db/index.ts';

export interface EstadoDecisao { ok?: string; erro?: string }

/**
 * Única gravação sem login: o cliente aprova ou recusa o orçamento pelo link
 * que a loja mandou. Quem confere é o banco (decidir_orcamento_publico): só a
 * OS daquele token, só se estiver aguardando resposta e com o total que o
 * cliente viu. Nada vem da sessão porque não há sessão.
 */
export async function decidirOrcamentoPublicoAcao(_a: EstadoDecisao, f: FormData): Promise<EstadoDecisao> {
  const token = String(f.get('token') ?? '');
  const decisao = String(f.get('decisao') ?? '');
  const total = Number(f.get('total'));
  if (decisao !== 'aprovado' && decisao !== 'recusado') return { erro: 'Escolha aprovar ou recusar.' };
  try {
    await decidirOrcamentoPublico(token, decisao, total);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
    throw e;
  }
  revalidatePath(`/acompanhar/${token}`);
  return { ok: decisao === 'aprovado' ? 'Orçamento aprovado. A loja já pode fazer o conserto.' : 'Orçamento recusado. A loja vai entrar em contato.' };
}
