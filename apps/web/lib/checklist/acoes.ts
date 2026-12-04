'use server';

import { revalidatePath } from 'next/cache';
import {
  CATEGORIAS_MARGEM, ehUsoChecklist, ErroDominio, limparRotuloChecklist, MAXIMO_ROTULO_CHECKLIST, ROTULO_CATEGORIA_MARGEM, type MargensAlvo,
} from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { lerMargem } from '@/lib/entrada/formulario.ts';
import { adicionarItemChecklist, ajustarItemChecklist, salvarMargensAlvo } from './dados.ts';

export interface EstadoChecklist { ok?: string; erro?: string }

function tratar(e: unknown): EstadoChecklist {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  throw e;
}

function revalidar() {
  revalidatePath('/configuracoes');
  revalidatePath('/vender');
  revalidatePath('/estoque/entrada');
  revalidatePath('/assistencia/nova');
}

export async function adicionarItemChecklistAcao(_a: EstadoChecklist, form: FormData): Promise<EstadoChecklist> {
  const s = await exigirPermissao('config.loja');
  const uso = form.get('uso');
  if (!ehUsoChecklist(uso)) return { erro: 'Checklist desconhecido. Recarregue a página.' };
  const rotulo = limparRotuloChecklist(form.get('rotulo'));
  if (!rotulo) return { erro: `Digite o nome do item, de 1 a ${MAXIMO_ROTULO_CHECKLIST} caracteres.` };
  try {
    await comEmpresa(contexto(s), (tx) => adicionarItemChecklist(tx, uso, rotulo, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidar();
  return { ok: `"${rotulo}" adicionado.` };
}

export async function ajustarItemChecklistAcao(_a: EstadoChecklist, form: FormData): Promise<EstadoChecklist> {
  const s = await exigirPermissao('config.loja');
  const uso = form.get('uso');
  const chave = String(form.get('chave') ?? '');
  if (!ehUsoChecklist(uso) || !/^[a-z0-9_]{1,20}$/.test(chave)) return { erro: 'Item do checklist não encontrado. Recarregue a página.' };
  const mudanca = { ativo: form.get('ativo') === 'sim', obrigatorio: form.get('obrigatorio') === 'sim' };
  try {
    await comEmpresa(contexto(s), (tx) => ajustarItemChecklist(tx, uso, chave, mudanca, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidar();
  return {};
}

export interface EstadoMargens { ok?: string; erro?: string; erros?: Partial<Record<keyof MargensAlvo, string>> }

export async function salvarMargensAlvoAcao(_a: EstadoMargens, form: FormData): Promise<EstadoMargens> {
  const s = await exigirPermissao('config.loja');
  const margens = {} as MargensAlvo;
  const erros: EstadoMargens['erros'] = {};
  for (const c of CATEGORIAS_MARGEM) {
    const bps = lerMargem(String(form.get(c) ?? ''));
    if (bps === null) erros[c] = `${ROTULO_CATEGORIA_MARGEM[c]}: de 0 a 90%, como 22 ou 22,5.`;
    else margens[c] = bps;
  }
  if (Object.keys(erros).length) return { erros };
  try {
    await comEmpresa(contexto(s), (tx) => salvarMargensAlvo(tx, margens, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes');
  revalidatePath('/estoque/entrada');
  return { ok: 'Margens-alvo salvas.' };
}
