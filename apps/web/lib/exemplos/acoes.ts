'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { armazemSupabase } from '@/lib/fotos/armazem.ts';
import { apagarExemplos, carregarExemplos } from './dados.ts';

export interface EstadoExemplos { erro?: string }

function tratar(e: unknown): EstadoExemplos {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
  throw e;
}

function atualizarTelas() {
  for (const p of ['/', '/estoque', '/estoque/produtos', '/configuracoes']) revalidatePath(p);
}

/** Volta para a tela de onde veio, com o aviso no endereço (a seção que mostraria a mensagem some ao apagar). */
function voltar(form: FormData | null, aviso: 'apagados' | 'carregados'): never {
  const origem = form?.get('voltar') === 'inicio' ? '/?' : '/configuracoes?aba=listas&';
  redirect(`${origem}exemplos=${aviso}`);
}

export async function apagarExemplosAcao(_a: EstadoExemplos, form: FormData): Promise<EstadoExemplos> {
  const s = await exigirPermissao('config.loja');
  if (form.get('confirmar') !== 'sim') return { erro: 'Confirme na janela para apagar os exemplos.' };
  let fotos: string[] = [];
  try {
    fotos = (await comEmpresa(contexto(s), (tx) => apagarExemplos(tx))).fotos;
  } catch (e) {
    return tratar(e);
  }
  // fotos de aparelhos de exemplo saem do Storage depois do commit
  if (fotos.length > 0) await armazemSupabase.apagar(fotos);
  atualizarTelas();
  voltar(form, 'apagados');
}

export async function carregarExemplosAcao(_a: EstadoExemplos, form: FormData): Promise<EstadoExemplos> {
  const s = await exigirPermissao('config.loja');
  try {
    await comEmpresa(contexto(s), (tx) => carregarExemplos(tx, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  atualizarTelas();
  voltar(form, 'carregados');
}
