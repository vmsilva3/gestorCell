import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { Permissao } from '@gestorcell/core';
import { buscarSessao, type ContextoBanco, type SessaoBanco } from '@/lib/db/index.ts';
import { clienteAuth } from './supabase.ts';
import { garantirPermissao } from './regras.ts';

export type Sessao = SessaoBanco & { authId: string };

/** Id do login conferido (assinatura do token), ou null. */
export const lerAuthId = cache(async (): Promise<string | null> => {
  const supabase = await clienteAuth();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || typeof sub !== 'string' || !sub) return null;
  return sub;
});

/** Sessão completa (login + empresa + perfil), uma consulta por requisição. */
export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const authId = await lerAuthId();
  if (!authId) return null;
  const s = await buscarSessao(authId);
  return s ? { ...s, authId } : null;
});

/**
 * Para toda página ou ação que precisa de loja. Sem login, vai para Entrar;
 * logado mas sem loja ligada ao login, vai para Primeiro acesso.
 */
export async function exigirSessao(): Promise<Sessao> {
  const authId = await lerAuthId();
  if (!authId) redirect('/entrar');
  const s = await obterSessao();
  if (!s) redirect('/primeiro-acesso');
  return s;
}

/** Sessão + permissão conferida no servidor. Use em toda ação que grava. */
export async function exigirPermissao(chave: Permissao): Promise<Sessao> {
  const s = await exigirSessao();
  garantirPermissao(s.permissoes, chave);
  return s;
}

/** O contexto para `comEmpresa`: sempre da sessão, nunca do formulário. */
export function contexto(s: Sessao): ContextoBanco {
  return { empresaId: s.empresaId, usuarioId: s.usuarioId };
}
