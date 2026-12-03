'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao, type Sessao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { criarPerfil, editarPerfil, type Eu } from './dados.ts';
import { validarPerfil, type DadosPerfil } from './regras.ts';

export interface EstadoPerfil { ok?: string; erro?: string; erros?: Partial<Record<keyof DadosPerfil, string>> }

const eu = (s: Sessao): Eu => ({ empresaId: s.empresaId, usuarioId: s.usuarioId, permissoes: s.permissoes });

function tratar(e: unknown): EstadoPerfil {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  throw e;
}

/** Cria (sem id) ou muda (com id) um perfil; volta para o perfil salvo. */
export async function salvarPerfilAcao(_a: EstadoPerfil, form: FormData): Promise<EstadoPerfil> {
  const s = await exigirPermissao('config.usuarios');
  const { dados, erros } = validarPerfil({ nome: form.get('nome'), permissoes: form.getAll('permissoes') });
  if (erros.nome || erros.permissoes) return { erros };
  const id = String(form.get('id') ?? '');
  let salvo: string;
  try {
    salvo = await comEmpresa(contexto(s), async (tx) => {
      if (id) { await editarPerfil(tx, id, dados, eu(s)); return id; }
      return criarPerfil(tx, dados, eu(s));
    });
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes');
  revalidatePath('/configuracoes/equipe');
  redirect(`/configuracoes?aba=permissoes&perfil=${salvo}&salvo=${id ? 'editado' : 'criado'}`);
}
