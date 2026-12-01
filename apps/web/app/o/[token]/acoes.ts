'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { aceitarOrcamentoPublico, ErroBancoInesperado } from '@/lib/db/index.ts';

export interface EstadoAceite { ok?: string; erro?: string }

/**
 * Gravação sem login: "Quero comprar" no link da loja. Quem confere é o banco
 * (aceitar_orcamento_publico): só o orçamento daquele token, aberto e válido.
 */
export async function aceitarOrcamentoAcao(_a: EstadoAceite, f: FormData): Promise<EstadoAceite> {
  const token = String(f.get('token') ?? '');
  try {
    await aceitarOrcamentoPublico(token);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
    throw e;
  }
  revalidatePath(`/o/${token}`);
  return { ok: 'Pronto! A loja recebeu o aviso e vai chamar você no WhatsApp.' };
}
