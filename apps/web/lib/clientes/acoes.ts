'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio, hojeNoFuso, MARCOS_POS_VENDA, type MarcoPosVenda } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { marcarPosVendaFeito, salvarCliente, salvarLinkAvaliacao } from './dados.ts';
import { lerDadosCliente, lerLinkAvaliacao } from './regras.ts';

export interface EstadoCliente { ok?: string; erro?: string }

export async function salvarClienteAcao(_a: EstadoCliente, f: FormData): Promise<EstadoCliente> {
  const s = await exigirPermissao('clientes.editar');
  const id = String(f.get('id') ?? '') || null;
  let novoId: string;
  try {
    const campos = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
    const dados = lerDadosCliente(campos, hojeNoFuso());
    // sem mudar o campo, a indicação fica como está (o nome pode repetir em outro cliente)
    const texto = f.has('indicadoPor') ? String(f.get('indicadoPor')).trim() : undefined;
    const indicadoPor = texto !== undefined && texto === String(f.get('indicadoPorAtual') ?? '').trim() && texto !== '' ? undefined : texto;
    novoId = await comEmpresa(contexto(s), (tx) => salvarCliente(tx, id, dados, { empresaId: s.empresaId, usuarioId: s.usuarioId }, indicadoPor));
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
    throw e;
  }
  revalidatePath('/clientes');
  if (id) { revalidatePath(`/clientes/${id}`); return { ok: 'Cliente salvo.' }; }
  redirect(`/clientes/${novoId}?novo=1`);
}

function erroDe(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

/** "Marcar como feito" no pós-venda: some da lista daquele marco. */
export async function marcarPosVendaAcao(_a: EstadoCliente, f: FormData): Promise<EstadoCliente> {
  const s = await exigirPermissao('clientes.editar');
  const marco = Number(f.get('marco'));
  if (!MARCOS_POS_VENDA.includes(marco as MarcoPosVenda)) return { erro: 'Escolha 7, 15, 30 ou 90 dias.' };
  try {
    await comEmpresa(contexto(s), (tx) => marcarPosVendaFeito(tx, String(f.get('venda') ?? ''), marco as MarcoPosVenda, s.empresaId));
  } catch (e) {
    return { erro: erroDe(e) };
  }
  revalidatePath('/clientes');
  return { ok: 'Feito.' };
}

/** Link de avaliação no Google (Configurações). */
export async function salvarLinkAvaliacaoAcao(_a: EstadoCliente, f: FormData): Promise<EstadoCliente> {
  const s = await exigirPermissao('config.loja');
  try {
    const link = lerLinkAvaliacao(String(f.get('avaliacao') ?? ''));
    await comEmpresa(contexto(s), (tx) => salvarLinkAvaliacao(tx, link, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: erroDe(e) };
  }
  revalidatePath('/configuracoes');
  revalidatePath('/clientes');
  return { ok: 'Link de avaliação salvo.' };
}
