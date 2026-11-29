'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { armazemSupabase } from './armazem.ts';
import { enviarFoto, removerFoto } from './dados.ts';
import { MENSAGEM_FOTO, TAMANHO_MAXIMO, type AlvoFoto } from './regras.ts';

export interface EstadoFoto { ok?: string; erro?: string; vez?: number }

function tratar(e: unknown, vez: number): EstadoFoto {
  if (e instanceof ErroDominio) return { erro: e.message, vez };
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message, vez }; }
  throw e;
}

const alvoDo = (form: FormData): AlvoFoto => (form.get('alvo') === 'os' ? 'os' : 'aparelho');
const caminhoDaTela = (alvo: AlvoFoto, id: string) => (alvo === 'os' ? `/assistencia/${id}` : `/estoque/${id}`);

export async function enviarFotoAcao(anterior: EstadoFoto, form: FormData): Promise<EstadoFoto> {
  const alvo = alvoDo(form);
  const s = await exigirPermissao(alvo === 'os' ? 'os.criar' : 'estoque.editar');
  const vez = (anterior.vez ?? 0) + 1;
  const id = String(form.get('id') ?? '');
  const arquivo = form.get('foto');
  if (!(arquivo instanceof Blob) || arquivo.size === 0) return { erro: MENSAGEM_FOTO.VAZIA, vez };
  if (arquivo.size > TAMANHO_MAXIMO) return { erro: MENSAGEM_FOTO.GRANDE, vez };
  try {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    await comEmpresa(contexto(s), (tx) => enviarFoto(tx, armazemSupabase, id, bytes, { empresaId: s.empresaId, usuarioId: s.usuarioId }, alvo));
  } catch (e) {
    return tratar(e, vez);
  }
  revalidatePath(caminhoDaTela(alvo, id));
  if (alvo === 'os') revalidatePath(`/assistencia/${id}/fotos`);
  return { ok: 'Foto guardada.', vez };
}

export async function removerFotoAcao(form: FormData): Promise<void> {
  const alvo = alvoDo(form);
  const s = await exigirPermissao(alvo === 'os' ? 'os.criar' : 'estoque.editar');
  const id = String(form.get('id') ?? '');
  const foto = String(form.get('foto') ?? '');
  let caminho: string | null = null;
  try {
    caminho = await comEmpresa(contexto(s), (tx) => removerFoto(tx, id, foto, { empresaId: s.empresaId, usuarioId: s.usuarioId }, alvo));
  } catch (e) {
    if (!(e instanceof ErroDominio)) throw e;
  }
  // só depois do commit: se apagar o arquivo falhar, a ficha já não mostra a foto
  if (caminho) await armazemSupabase.apagar([caminho]);
  revalidatePath(caminhoDaTela(alvo, id));
  if (alvo === 'os') revalidatePath(`/assistencia/${id}/fotos`);
}
