'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio, ehTipoLista, limparNomeItem } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { adicionarItem, definirAtivoItem } from './dados.ts';

export interface EstadoLista { ok?: string; erro?: string }

function tratar(e: unknown): EstadoLista {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  throw e;
}

export async function adicionarItemAcao(_a: EstadoLista, form: FormData): Promise<EstadoLista> {
  const s = await exigirPermissao('config.loja');
  const tipo = form.get('tipo');
  const nome = limparNomeItem(form.get('nome'));
  if (!ehTipoLista(tipo)) return { erro: 'Lista desconhecida.' };
  if (!nome) return { erro: 'Digite um nome de 1 a 60 caracteres.' };
  try {
    await comEmpresa(contexto(s), (tx) => adicionarItem(tx, tipo, nome, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes');
  return { ok: `"${nome}" adicionado.` };
}

export async function definirAtivoItemAcao(_a: EstadoLista, form: FormData): Promise<EstadoLista> {
  const s = await exigirPermissao('config.loja');
  const ativo = form.get('ativo') === 'sim';
  try {
    await comEmpresa(contexto(s), (tx) => definirAtivoItem(tx, String(form.get('id') ?? ''), ativo, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes');
  return {};
}
