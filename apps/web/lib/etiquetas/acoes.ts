'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { armazemSupabase } from '../fotos/armazem.ts';
import { TAMANHO_MAXIMO } from '../fotos/regras.ts';
import { MENSAGEM_LOGO, removerLogo, salvarModelo, tornarPadrao, trocarLogo } from './modelos.ts';

export interface EstadoEtiquetas { ok?: string; erro?: string; vez?: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TELA = '/estoque/etiquetas';
// o mesmo quadro da logo também fica em Configurações › Loja
const CONFIG_LOJA = '/configuracoes';

function tratar(e: unknown, vez: number): EstadoEtiquetas {
  if (e instanceof ErroDominio) return { erro: e.message, vez };
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message, vez }; }
  throw e;
}

export async function salvarModeloAcao(anterior: EstadoEtiquetas, form: FormData): Promise<EstadoEtiquetas> {
  const s = await exigirPermissao('config.loja');
  const vez = (anterior.vez ?? 0) + 1;
  const idForm = String(form.get('id') ?? '');
  const id = UUID.test(idForm) ? idForm : null;
  let salvo: string;
  try {
    salvo = await comEmpresa(contexto(s), (tx) => salvarModelo(tx, id, {
      nome: form.get('nome'), uso: form.get('uso'), tamanho: form.get('tamanho'), campos: form.getAll('campos'),
      parcelas: form.get('parcelas'), copias: form.get('copias'),
    }, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e, vez);
  }
  revalidatePath(TELA);
  if (id === null) redirect(`${TELA}?modelo=${salvo}&salvo=1`);
  return { ok: 'Modelo salvo.', vez };
}

export async function tornarPadraoAcao(form: FormData): Promise<void> {
  const s = await exigirPermissao('config.loja');
  const id = String(form.get('id') ?? '');
  try {
    await comEmpresa(contexto(s), (tx) => tornarPadrao(tx, id, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    if (!(e instanceof ErroDominio)) throw e;
  }
  revalidatePath(TELA);
}

export async function enviarLogoAcao(anterior: EstadoEtiquetas, form: FormData): Promise<EstadoEtiquetas> {
  const s = await exigirPermissao('config.loja');
  const vez = (anterior.vez ?? 0) + 1;
  const arquivo = form.get('logo');
  if (!(arquivo instanceof Blob) || arquivo.size === 0) return { erro: MENSAGEM_LOGO.VAZIA, vez };
  if (arquivo.size > TAMANHO_MAXIMO) return { erro: MENSAGEM_LOGO.GRANDE, vez };
  let antigo: string | null;
  try {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    antigo = await comEmpresa(contexto(s), (tx) => trocarLogo(tx, armazemSupabase, bytes, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e, vez);
  }
  // só depois do commit: a logo antiga já não aparece em lugar nenhum
  if (antigo) await armazemSupabase.apagar([antigo]);
  revalidatePath(TELA);
  revalidatePath(CONFIG_LOJA);
  return { ok: 'Logo guardada.', vez };
}

export async function removerLogoAcao(): Promise<void> {
  const s = await exigirPermissao('config.loja');
  const antigo = await comEmpresa(contexto(s), (tx) => removerLogo(tx, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  if (antigo) await armazemSupabase.apagar([antigo]);
  revalidatePath(TELA);
  revalidatePath(CONFIG_LOJA);
}
