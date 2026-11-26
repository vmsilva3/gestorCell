'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ErroDominio, lerQuantidade } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { abrirInventario, cancelarInventario, concluirInventario, desfazerLeitura, registrarLeitura } from './dados.ts';
import { mensagemLeitura } from './regras.ts';

export interface EstadoLeitura { texto?: string; ok?: boolean; vez?: number }

function erro(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return e.message;
  }
  throw e;
}

export async function abrirInventarioAcao(): Promise<void> {
  const s = await exigirPermissao('estoque.inventario');
  const id = await comEmpresa(contexto(s), (tx) => abrirInventario(tx, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  redirect(`/estoque/inventario/${id}`);
}

export async function lerCodigoAcao(anterior: EstadoLeitura, form: FormData): Promise<EstadoLeitura> {
  const s = await exigirPermissao('estoque.inventario');
  const id = String(form.get('id') ?? '');
  const vez = (anterior.vez ?? 0) + 1;
  try {
    const qtdTexto = String(form.get('quantidade') ?? '').trim();
    const quantidade = qtdTexto ? lerQuantidade(qtdTexto) : 1;
    const r = await comEmpresa(contexto(s), (tx) =>
      registrarLeitura(tx, id, String(form.get('codigo') ?? ''), quantidade, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    revalidatePath(`/estoque/inventario/${id}`);
    return { ...mensagemLeitura(r), vez };
  } catch (e) {
    return { texto: erro(e), ok: false, vez };
  }
}

export async function desfazerLeituraAcao(form: FormData): Promise<void> {
  const s = await exigirPermissao('estoque.inventario');
  const id = String(form.get('id') ?? '');
  const leitura = Number.parseInt(String(form.get('leitura') ?? ''), 10);
  if (Number.isSafeInteger(leitura)) await comEmpresa(contexto(s), (tx) => desfazerLeitura(tx, id, leitura));
  revalidatePath(`/estoque/inventario/${id}`);
}

export interface EstadoConclusao { erro?: string }

export async function concluirInventarioAcao(_a: EstadoConclusao, form: FormData): Promise<EstadoConclusao> {
  const s = await exigirPermissao('estoque.inventario');
  const id = String(form.get('id') ?? '');
  const opcoes = {
    ajustarProdutos: form.get('ajustarProdutos') === 'sim',
    zerarNaoContados: form.get('zerarNaoContados') === 'sim',
    baixarFaltantes: form.get('baixarFaltantes') === 'sim',
  };
  // dar baixa em aparelho exige também a permissão de baixa
  if (opcoes.baixarFaltantes) await exigirPermissao('estoque.baixa');
  try {
    await comEmpresa(contexto(s), (tx) => concluirInventario(tx, id, opcoes, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: erro(e) };
  }
  redirect(`/estoque/inventario/${id}`);
}

export async function cancelarInventarioAcao(form: FormData): Promise<void> {
  const s = await exigirPermissao('estoque.inventario');
  const id = String(form.get('id') ?? '');
  await comEmpresa(contexto(s), (tx) => cancelarInventario(tx, id, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  redirect('/estoque/inventario');
}
