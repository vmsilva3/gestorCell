'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { armazemSupabase } from '@/lib/fotos/armazem.ts';
import { apagarExemplos, carregarExemplos } from './dados.ts';

export interface EstadoExemplos { ok?: string; erro?: string }

function tratar(e: unknown): EstadoExemplos {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
  throw e;
}

function atualizarTelas() {
  for (const p of ['/', '/estoque', '/estoque/produtos', '/configuracoes']) revalidatePath(p);
}

export async function apagarExemplosAcao(_a: EstadoExemplos, form: FormData): Promise<EstadoExemplos> {
  const s = await exigirPermissao('config.loja');
  if (form.get('confirmar') !== 'sim') return { erro: 'Marque a confirmação para apagar.' };
  let fotos: string[] = [];
  let texto: string;
  try {
    const r = await comEmpresa(contexto(s), (tx) => apagarExemplos(tx));
    fotos = r.fotos;
    texto = `Dados de exemplo apagados: ${r.aparelhos} ${r.aparelhos === 1 ? 'aparelho' : 'aparelhos'} e ${r.produtos} ${r.produtos === 1 ? 'acessório' : 'acessórios'}.`;
  } catch (e) {
    return tratar(e);
  }
  // fotos de aparelhos de exemplo saem do Storage depois do commit
  if (fotos.length > 0) await armazemSupabase.apagar(fotos);
  atualizarTelas();
  return { ok: texto };
}

export async function carregarExemplosAcao(_a: EstadoExemplos): Promise<EstadoExemplos> {
  const s = await exigirPermissao('config.loja');
  try {
    await comEmpresa(contexto(s), (tx) => carregarExemplos(tx, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  atualizarTelas();
  return { ok: 'Dados de exemplo carregados. Veja no Estoque.' };
}
