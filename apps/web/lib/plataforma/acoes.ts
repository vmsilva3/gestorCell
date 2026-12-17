'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio } from '@gestorcell/core';
import { exigirPlataforma } from '@/lib/auth/sessao.ts';
import { decidirLiberacao, definirCortesia } from '@/lib/db/index.ts';

/**
 * Aprova ou recusa uma loja nova (B7). Quem decide vem do login conferido; o
 * banco confere de novo se o e-mail administra o Givtec.
 */
export async function decidirLoja(form: FormData): Promise<void> {
  const login = await exigirPlataforma();
  const empresaId = String(form.get('empresa') ?? '');
  const decisao = form.get('decisao') === 'liberada' ? 'liberada' : 'recusada';
  let aviso = decisao === 'liberada' ? 'aprovada' : 'recusada';
  try {
    await decidirLiberacao(login.email, empresaId, decisao);
  } catch (e) {
    if (!(e instanceof ErroDominio)) throw e;
    aviso = e.codigo;
  }
  revalidatePath('/aprovar-lojas');
  redirect(`/aprovar-lojas?aviso=${encodeURIComponent(aviso)}`);
}

/**
 * Dá ou tira a cortesia de uma loja (decisão do dono, 17/12/2026). Tirar dá
 * 7 dias de teste a partir de hoje; o banco confere quem administra e recusa
 * a cortesia para quem paga pela Stripe.
 */
export async function mudarCortesia(form: FormData): Promise<void> {
  const login = await exigirPlataforma();
  const empresaId = String(form.get('empresa') ?? '');
  const dar = form.get('cortesia') === 'dar';
  let aviso = dar ? 'cortesia_dada' : 'cortesia_tirada';
  try {
    await definirCortesia(login.email, empresaId, dar);
  } catch (e) {
    if (!(e instanceof ErroDominio)) throw e;
    aviso = e.codigo;
  }
  revalidatePath('/aprovar-lojas');
  redirect(`/aprovar-lojas?aviso=${encodeURIComponent(aviso)}`);
}
