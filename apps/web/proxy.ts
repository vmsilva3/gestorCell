import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { ehRotaPublica } from '@/lib/auth/regras.ts';

/**
 * Renova a sessão do Supabase Auth a cada requisição e manda quem não está
 * logado para Entrar. É só a primeira barreira: cada página e ação confere a
 * sessão e a permissão de novo no servidor (lib/auth/sessao.ts).
 */
export async function proxy(req: NextRequest) {
  let resposta = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chave) {
    return new NextResponse('Login não configurado neste ambiente.', { status: 503 });
  }

  const supabase = createServerClient(url, chave, {
    cookieOptions: { secure: process.env.VERCEL === '1' },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (lista) => {
        for (const { name, value } of lista) req.cookies.set(name, value);
        resposta = NextResponse.next({ request: req });
        for (const { name, value, options } of lista) resposta.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const logado = typeof data?.claims?.sub === 'string';
  const caminho = req.nextUrl.pathname;

  // Quem não está logado e abre o endereço principal vê a página de venda
  // (arquivo estático em public/site). Logado, "/" é o Início da loja.
  if (!logado && caminho === '/') {
    const r = NextResponse.rewrite(new URL('/site/index.html', req.url));
    for (const c of resposta.cookies.getAll()) r.cookies.set(c);
    return r;
  }

  if (!logado && !ehRotaPublica(caminho)) {
    const destino = req.nextUrl.clone();
    destino.pathname = '/entrar';
    destino.search = '';
    if (caminho !== '/') destino.searchParams.set('volta', `${caminho}${req.nextUrl.search}`);
    const r = NextResponse.redirect(destino);
    for (const c of resposta.cookies.getAll()) r.cookies.set(c);
    return r;
  }
  return resposta;
}

export const config = {
  // Tudo, menos arquivos estáticos do Next, ícones e o manifesto do app
  // (precisam abrir sem login para o celular instalar o app) e os arquivos
  // que o Google lê (robots.txt e sitemap.xml).
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icone|icon|apple-icon|manifest.webmanifest|robots.txt$|sitemap.xml$|.*\\.(?:png|svg|jpg|jpeg|webp|ico)$).*)'],
};
