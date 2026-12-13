import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';
import { ipDaRequisicao } from '../termos/regras.ts';
import { chaveDoLogin } from './chave-login.ts';

export function configSupabase(): { url: string; chave: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chave) {
    throw new Error('Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ver apps/web/.env.example).');
  }
  return { url, chave };
}

/**
 * Cliente do Supabase Auth no servidor, com a sessão nos cookies. Só para
 * login: os dados nunca passam pela API do Supabase (ver decisão 0003).
 */
export async function clienteAuth() {
  // cookies() antes de tudo: torna a rota dinâmica (nunca gerada no build).
  const loja = await cookies();
  const { url, chave } = configSupabase();
  return criar(loja, url, chave, {});
}

/** Só para o Entrar: o limite de tentativas conta quem está tentando (ver chave-login.ts). */
export async function clienteDoLogin() {
  const loja = await cookies();
  const h = await headers();
  const config = configSupabase();
  // x-forwarded-for é posto pela Vercel, não pelo navegador
  const login = chaveDoLogin(config.chave, process.env.SUPABASE_SECRET_KEY, ipDaRequisicao(h.get('x-forwarded-for'), h.get('x-real-ip')));
  return criar(loja, config.url, login.chave, login.headers);
}

function criar(loja: Awaited<ReturnType<typeof cookies>>, url: string, chave: string, extras: Record<string, string>) {
  return createServerClient(url, chave, {
    // na Vercel (sempre HTTPS) o cookie do login nunca vai por HTTP
    cookieOptions: { secure: process.env.VERCEL === '1' },
    global: { headers: extras },
    cookies: {
      getAll: () => loja.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) loja.set(name, value, options);
        } catch {
          // Em Server Component não dá para gravar cookie; o proxy renova a sessão.
        }
      },
    },
  });
}
