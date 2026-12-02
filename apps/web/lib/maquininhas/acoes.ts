'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { criarMaquininha, definirAtiva, definirPadrao, editarMaquininha } from './dados.ts';
import { temErros, validarMaquininha, type ErrosMaquininha } from './regras.ts';

export interface EstadoMaquininha {
  ok?: string;
  erro?: string;
  erros?: ErrosMaquininha;
  vez?: number;
  /** O que a pessoa digitou, para o formulário não perder quando dá erro (o React 19 limpa o form a cada envio). */
  valores?: Record<string, string>;
}

function tratar(e: unknown): EstadoMaquininha {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
  throw e;
}

const ler = (form: FormData) => (campo: string) => String(form.get(campo) ?? '');

export async function salvarMaquininhaAcao(anterior: EstadoMaquininha, form: FormData): Promise<EstadoMaquininha> {
  const s = await exigirPermissao('config.loja');
  const vez = (anterior.vez ?? 0) + 1;
  const valores = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 80)]));
  const { dados, erros } = validarMaquininha(ler(form));
  if (temErros(erros)) return { erros, vez, valores };
  const id = String(form.get('id') ?? '');
  const q = { empresaId: s.empresaId, usuarioId: s.usuarioId };
  try {
    await comEmpresa(contexto(s), (tx) => (id ? editarMaquininha(tx, id, dados, q) : criarMaquininha(tx, dados, q).then(() => undefined)));
  } catch (e) {
    return { ...tratar(e), vez, valores };
  }
  revalidatePath('/configuracoes/maquininhas');
  revalidatePath('/configuracoes');
  return { ok: id ? `"${dados.nome}" atualizada.` : `"${dados.nome}" cadastrada.`, vez };
}

export async function padraoMaquininhaAcao(form: FormData): Promise<void> {
  const s = await exigirPermissao('config.loja');
  await comEmpresa(contexto(s), (tx) => definirPadrao(tx, String(form.get('id') ?? ''), { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  revalidatePath('/configuracoes/maquininhas');
  revalidatePath('/configuracoes');
}

export async function ativaMaquininhaAcao(form: FormData): Promise<void> {
  const s = await exigirPermissao('config.loja');
  await comEmpresa(contexto(s), (tx) => definirAtiva(tx, String(form.get('id') ?? ''), form.get('ativa') === 'sim', { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  revalidatePath('/configuracoes/maquininhas');
  revalidatePath('/configuracoes');
}
