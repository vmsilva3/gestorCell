import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { clienteAuth } from '@/lib/auth/supabase.ts';

const TIPOS: readonly EmailOtpType[] = ['signup', 'email', 'invite', 'magiclink', 'recovery', 'email_change'];

/**
 * Volta do link de confirmação do e-mail. Aceita os dois formatos do Supabase:
 * `?code=` (PKCE, padrão do @supabase/ssr) e `?token_hash=&type=`.
 * Deu certo: segue para Concluir cadastro (que vai ao Início se a loja já existe).
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const code = p.get('code');
  const tokenHash = p.get('token_hash');
  const tipo = p.get('type') as EmailOtpType | null;
  const supabase = await clienteAuth();

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && tipo && TIPOS.includes(tipo)) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo })).error;
  }

  const destino = req.nextUrl.clone();
  destino.search = '';
  if (ok) {
    destino.pathname = '/concluir-cadastro';
  } else {
    destino.pathname = '/entrar';
    destino.searchParams.set('aviso', 'link');
  }
  return NextResponse.redirect(destino);
}
