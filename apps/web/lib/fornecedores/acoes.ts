'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import type { EstadoLista } from '@/lib/listas/acoes.ts';
import { acharOuCriarFornecedor, definirAtivoFornecedor, ehListaFornecedor } from './dados.ts';
import { limparNome } from './regras.ts';

function tratar(e: unknown): EstadoLista {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  throw e;
}

export async function adicionarFornecedorAcao(_a: EstadoLista, form: FormData): Promise<EstadoLista> {
  const s = await exigirPermissao('config.loja');
  const lista = form.get('tipo');
  if (!ehListaFornecedor(lista)) return { erro: 'Lista desconhecida.' };
  const nome = limparNome(String(form.get('nome') ?? ''));
  try {
    await comEmpresa(contexto(s), (tx) => acharOuCriarFornecedor(tx, lista, nome, s.empresaId));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes');
  return { ok: `"${nome}" adicionado.` };
}

export async function definirAtivoFornecedorAcao(_a: EstadoLista, form: FormData): Promise<EstadoLista> {
  const s = await exigirPermissao('config.loja');
  const lista = form.get('tipo');
  if (!ehListaFornecedor(lista)) return { erro: 'Lista desconhecida.' };
  try {
    await comEmpresa(contexto(s), (tx) => definirAtivoFornecedor(tx, lista, String(form.get('id') ?? ''), form.get('ativo') === 'sim'));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes');
  return {};
}
