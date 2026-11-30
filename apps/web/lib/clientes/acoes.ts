'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ErroDominio, hojeNoFuso } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { salvarCliente } from './dados.ts';
import { lerDadosCliente } from './regras.ts';

export interface EstadoCliente { ok?: string; erro?: string }

export async function salvarClienteAcao(_a: EstadoCliente, f: FormData): Promise<EstadoCliente> {
  const s = await exigirPermissao('clientes.editar');
  const id = String(f.get('id') ?? '') || null;
  let novoId: string;
  try {
    const campos = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
    const dados = lerDadosCliente(campos, hojeNoFuso());
    novoId = await comEmpresa(contexto(s), (tx) => salvarCliente(tx, id, dados, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
    throw e;
  }
  revalidatePath('/clientes');
  if (id) { revalidatePath(`/clientes/${id}`); return { ok: 'Cliente salvo.' }; }
  redirect(`/clientes/${novoId}?novo=1`);
}
