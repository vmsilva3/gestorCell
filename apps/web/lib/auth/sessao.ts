import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { conferirAcao, pode, type Permissao } from '@gestorcell/core';
import { acessoAtual } from '@/lib/cobranca/acesso.ts';
import { buscarSessao, ehAdministradorPlataforma, type ContextoBanco, type SessaoBanco } from '@/lib/db/index.ts';
import { clienteAuth } from './supabase.ts';
import { garantirPermissao } from './regras.ts';

export type Sessao = SessaoBanco & { authId: string };

export interface Login {
  authId: string;
  email: string;
  /** user_metadata do Supabase Auth (o cadastro guarda nome e loja aqui). */
  metadados: unknown;
}

/** Login conferido (assinatura do token), ou null. */
export const lerLogin = cache(async (): Promise<Login | null> => {
  const supabase = await clienteAuth();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const sub = claims?.sub;
  if (error || !claims || typeof sub !== 'string' || !sub) return null;
  return { authId: sub, email: typeof claims.email === 'string' ? claims.email : '', metadados: claims.user_metadata };
});

/** Id do login conferido, ou null. */
export async function lerAuthId(): Promise<string | null> {
  return (await lerLogin())?.authId ?? null;
}

/** Sessão completa (login + empresa + perfil), uma consulta por requisição. */
export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const authId = await lerAuthId();
  if (!authId) return null;
  const s = await buscarSessao(authId);
  return s ? { ...s, authId } : null;
});

/**
 * Para toda página ou ação que precisa de loja. Sem login, vai para Entrar;
 * logado mas sem loja ligada ao login, vai para Concluir cadastro; loja que
 * ainda não foi aprovada (ou foi recusada), para a tela de espera.
 */
export async function exigirSessao(): Promise<Sessao> {
  const authId = await lerAuthId();
  if (!authId) redirect('/entrar');
  const s = await obterSessao();
  if (!s) redirect('/concluir-cadastro');
  if (s.situacao !== 'liberada') redirect('/aguardando-liberacao');
  return s;
}

/** Sessão de loja aprovada, ou null (para rotas de API, que respondem 401). */
export async function sessaoLiberada(): Promise<Sessao | null> {
  const s = await obterSessao();
  return s && s.situacao === 'liberada' ? s : null;
}

/**
 * Quem administra o Givtec (aprova lojas novas). O e-mail vem do login
 * conferido; o banco confere a lista. Sem isso, a página não existe (404).
 */
export async function exigirPlataforma(): Promise<Login> {
  const login = await lerLogin();
  if (!login) redirect('/entrar');
  if (!login.email || !(await ehAdministradorPlataforma(login.email))) notFound();
  return login;
}

/**
 * Para páginas: sem a permissão, vai para a tela "Sem acesso" (em vez da
 * página de erro). Ações que gravam usam exigirPermissao, que interrompe com erro.
 */
export async function exigirPermissaoTela(chave: Permissao): Promise<Sessao> {
  const s = await exigirSessao();
  if (!pode(s.permissoes, chave)) redirect('/sem-acesso');
  return s;
}

/**
 * Sessão + permissão conferida no servidor. Use em toda ação que grava. Com a
 * loja só para ver e exportar (assinatura, C5), recusa tudo menos exportar e
 * cuidar da assinatura (`conferirAcao` do core).
 */
export async function exigirPermissao(chave: Permissao): Promise<Sessao> {
  const s = await exigirSessao();
  garantirPermissao(s.permissoes, chave);
  conferirAcao(await acessoAtual(contexto(s)), chave);
  return s;
}

/**
 * Como exigirPermissao, mas para o que só consulta (baixar planilha, gerar o
 * link de algo que já existe): funciona com a loja só para ver e exportar.
 * Quem usa está na lista CONSULTAS de `regra-permissao.test.ts`.
 */
export async function exigirPermissaoConsulta(chave: Permissao): Promise<Sessao> {
  const s = await exigirSessao();
  garantirPermissao(s.permissoes, chave);
  return s;
}

/** O contexto para `comEmpresa`: sempre da sessão, nunca do formulário. */
export function contexto(s: Sessao): ContextoBanco {
  return { empresaId: s.empresaId, usuarioId: s.usuarioId };
}
