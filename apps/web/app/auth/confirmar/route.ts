import { NextResponse, type NextRequest } from 'next/server';
import { clienteAuth } from '@/lib/auth/supabase.ts';
import { destinoDoLink, envioDoProprioSite, tipoDeLink, tokenValido } from '@/lib/auth/aceite-link.ts';

/**
 * GET: links antigos (`?code=` do cadastro) ainda funcionam. Link com
 * `token_hash` vai para a tela "Aceitar" (B5), sem gastar o token: quem abre o
 * link sozinho (antivírus, leitor de e-mail) não consome o convite.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const destino = req.nextUrl.clone();
  const code = p.get('code');
  if (code) {
    const { error } = await (await clienteAuth()).auth.exchangeCodeForSession(code);
    destino.search = '';
    destino.pathname = error ? '/entrar' : '/concluir-cadastro';
    if (error) destino.searchParams.set('aviso', 'link');
    return NextResponse.redirect(destino);
  }
  const hash = p.get('token_hash');
  const tipo = tipoDeLink(p.get('type'));
  destino.search = '';
  if (tokenValido(hash) && tipo) {
    destino.pathname = '/auth/aceitar';
    destino.searchParams.set('token_hash', hash);
    destino.searchParams.set('type', tipo);
  } else {
    destino.pathname = '/entrar';
    destino.searchParams.set('aviso', 'link');
  }
  return NextResponse.redirect(destino);
}

/** POST do botão "Aceitar": só aqui o token é gasto e a sessão nasce. */
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const hash = form.get('token_hash');
  const tipo = tipoDeLink(form.get('type'));
  const destino = req.nextUrl.clone();
  destino.search = '';
  let ok = false;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (envioDoProprioSite(req.headers.get('origin'), host) && tokenValido(hash) && tipo) {
    ok = !(await (await clienteAuth()).auth.verifyOtp({ token_hash: hash, type: tipo })).error;
  }
  if (ok && tipo) {
    destino.pathname = destinoDoLink(tipo);
  } else {
    destino.pathname = '/entrar';
    destino.searchParams.set('aviso', 'link');
  }
  // 303: depois do POST o navegador abre o destino com GET
  return NextResponse.redirect(destino, 303);
}
