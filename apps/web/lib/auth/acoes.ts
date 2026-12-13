'use server';

import { redirect } from 'next/navigation';
import { clienteAuth, clienteDoLogin } from './supabase.ts';
import { caminhoSeguro, mensagemErroLogin } from './regras.ts';

export interface EstadoEntrar {
  erro?: string;
  email?: string;
}

export async function entrar(_anterior: EstadoEntrar, dados: FormData): Promise<EstadoEntrar> {
  const email = String(dados.get('email') ?? '').trim().toLowerCase();
  const senha = String(dados.get('senha') ?? '');
  if (!email || !senha) {
    return { erro: 'Preencha o e-mail e a senha.', email };
  }
  const supabase = await clienteDoLogin();
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) {
    return { erro: mensagemErroLogin(error.code), email };
  }
  redirect(caminhoSeguro(dados.get('volta')));
}

export async function sair(): Promise<void> {
  const supabase = await clienteAuth();
  await supabase.auth.signOut();
  redirect('/entrar');
}
