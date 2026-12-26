'use server';

import { redirect } from 'next/navigation';
import { MENSAGEM_SENHA_VAZADA } from '@gestorcell/core';
import { SENHA_MINIMA } from '@/lib/cadastro/regras.ts';
import { lerLogin } from './sessao.ts';
import { senhaJaVazou } from './senha-vazada.ts';
import { clienteAuth } from './supabase.ts';

/** Erro de campo aparece embaixo dele; `erroGeral` é o que não se corrige num campo. */
export interface EstadoSenha { erros?: { senha?: string; repetida?: string }; erroGeral?: string }

export async function definirSenha(_a: EstadoSenha, form: FormData): Promise<EstadoSenha> {
  if (!(await lerLogin())) redirect('/entrar');
  const senha = String(form.get('senha') ?? '');
  const repetida = String(form.get('repetida') ?? '');
  if (senha.length < SENHA_MINIMA) return { erros: { senha: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` } };
  if (senha.length > 72) return { erros: { senha: 'Use no máximo 72 caracteres na senha.' } };
  if (senha !== repetida) return { erros: { repetida: 'As duas senhas não são iguais. Digite de novo.' } };
  if (await senhaJaVazou(senha)) return { erros: { senha: MENSAGEM_SENHA_VAZADA } };
  const supabase = await clienteAuth();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) {
    if (error.code === 'weak_password') return { erros: { senha: 'Senha fraca. Use letras e números.' } };
    if (error.code === 'same_password') return { erros: { senha: 'Use uma senha diferente da atual.' } };
    return { erroGeral: 'Não foi possível salvar a senha agora. Tente de novo.' };
  }
  redirect('/');
}

export interface EstadoEsqueci { enviado?: boolean; erro?: string }

/**
 * Manda o link de criar senha. A resposta é sempre a mesma, exista ou não a
 * conta, para a tela não revelar quais e-mails estão cadastrados.
 */
export async function esqueciSenha(_a: EstadoEsqueci, form: FormData): Promise<EstadoEsqueci> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erro: 'Confira o e-mail: precisa ser como nome@exemplo.com.br.' };
  const { headers } = await import('next/headers');
  const { origemDoApp } = await import('@/lib/cadastro/regras.ts');
  const h = await headers();
  let voltar: string;
  try {
    voltar = `${origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'))}/auth/convite`;
  } catch (e) {
    console.error(e);
    return { erro: 'Não está disponível agora por um problema de configuração. Avise o suporte.' };
  }
  const supabase = await clienteAuth();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: voltar });
  if (error && (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit')) {
    return { erro: 'Muitos pedidos seguidos. Espere alguns minutos e tente de novo.' };
  }
  if (error) console.error('esqueci senha:', error.code, error.message);
  return { enviado: true };
}
