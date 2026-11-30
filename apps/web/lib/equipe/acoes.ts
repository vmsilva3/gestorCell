'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { convidadorSupabase } from '@/lib/auth/admin.ts';
import { contexto, exigirPermissao, type Sessao } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { convidar, definirAtivo, definirBaseComissao, definirComissao, mudarPerfil, reenviarConvite, type QuemSou } from './dados.ts';
import { lerComissoes, validarConvite, type DadosConvite } from './regras.ts';

export interface EstadoEquipe {
  ok?: string;
  erro?: string;
  erros?: Partial<Record<keyof DadosConvite, string>>;
}

const quem = (s: Sessao): QuemSou => ({ empresaId: s.empresaId, usuarioId: s.usuarioId, permissoes: s.permissoes });

async function enderecoConvite(): Promise<string> {
  const h = await headers();
  return `${origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'))}/auth/convite`;
}

function tratar(e: unknown): EstadoEquipe {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  throw e;
}

export async function convidarAcao(_a: EstadoEquipe, form: FormData): Promise<EstadoEquipe> {
  const s = await exigirPermissao('config.usuarios');
  const { dados, erros } = validarConvite({ nome: form.get('nome'), email: form.get('email'), perfilId: form.get('perfilId') });
  if (Object.keys(erros).length > 0) return { erros };
  try {
    const voltar = await enderecoConvite();
    await comEmpresa(contexto(s), (tx) => convidar(tx, dados, quem(s), convidadorSupabase, voltar));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes/equipe');
  return { ok: `Convite enviado para ${dados.email}.` };
}

export async function reenviarAcao(_a: EstadoEquipe, form: FormData): Promise<EstadoEquipe> {
  const s = await exigirPermissao('config.usuarios');
  try {
    const voltar = await enderecoConvite();
    await comEmpresa(contexto(s), (tx) => reenviarConvite(tx, String(form.get('id') ?? ''), quem(s), convidadorSupabase, voltar));
  } catch (e) {
    return tratar(e);
  }
  return { ok: 'E-mail enviado. O link vale uma vez só: peça para abrir direto, sem encaminhar.' };
}

export async function mudarPerfilAcao(_a: EstadoEquipe, form: FormData): Promise<EstadoEquipe> {
  const s = await exigirPermissao('config.usuarios');
  try {
    await comEmpresa(contexto(s), (tx) => mudarPerfil(tx, String(form.get('id') ?? ''), String(form.get('perfilId') ?? ''), quem(s)));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes/equipe');
  return { ok: 'Perfil alterado.' };
}

export async function definirAtivoAcao(_a: EstadoEquipe, form: FormData): Promise<EstadoEquipe> {
  const s = await exigirPermissao('config.usuarios');
  const ativo = form.get('ativo') === 'sim';
  try {
    await comEmpresa(contexto(s), (tx) => definirAtivo(tx, String(form.get('id') ?? ''), ativo, quem(s), convidadorSupabase));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes/equipe');
  return { ok: ativo ? 'Acesso reativado.' : 'Acesso desativado.' };
}

export async function salvarComissaoAcao(_a: EstadoEquipe, form: FormData): Promise<EstadoEquipe> {
  const s = await exigirPermissao('config.usuarios');
  const lido = lerComissoes(form.get('venda'), form.get('servico'));
  if ('erro' in lido) return { erro: lido.erro };
  try {
    await comEmpresa(contexto(s), (tx) => definirComissao(tx, String(form.get('id') ?? ''), lido.vendaBps, lido.servicoBps, quem(s)));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes/equipe');
  return { ok: 'Comissão salva. Vale para as próximas vendas e entregas.' };
}

export async function salvarBaseComissaoAcao(_a: EstadoEquipe, form: FormData): Promise<EstadoEquipe> {
  const s = await exigirPermissao('config.usuarios');
  const base = form.get('base') === 'total' ? 'total' : form.get('base') === 'lucro' ? 'lucro' : null;
  if (!base) return { erro: 'Escolha se a comissão é sobre o total ou sobre o lucro.' };
  try {
    await comEmpresa(contexto(s), (tx) => definirBaseComissao(tx, base, quem(s)));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes/equipe');
  return { ok: 'Base da comissão salva. Vale para as próximas vendas.' };
}
