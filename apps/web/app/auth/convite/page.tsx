'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@supabase/ssr';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';

/**
 * Volta do e-mail de convite e do "Esqueci minha senha". O modelo padrão do Supabase entrega o acesso no
 * fragmento do endereço (#access_token=…), que só o navegador lê. Aqui ele
 * vira a sessão (cookies) e a pessoa segue para criar a senha. O cliente do
 * navegador é usado só para isso: os dados nunca passam pela API do Supabase.
 */
export default function AceitarConvite() {
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = p.get('access_token');
    const refreshToken = p.get('refresh_token');
    // tira os tokens da barra de endereço e do histórico
    window.history.replaceState(null, '', window.location.pathname);
    if (p.get('error') || !accessToken || !refreshToken) {
      setErro(p.get('error_code') === 'otp_expired'
        ? 'Este link já foi usado ou expirou: ele vale uma vez só. Peça um novo para quem convidou, ou use "Esqueci minha senha" na tela Entrar.'
        : 'Não deu para abrir o link. Peça um novo para quem convidou, ou use "Esqueci minha senha" na tela Entrar.');
      return;
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
    const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
    const supabase = createBrowserClient(url, chave, { cookieOptions: { secure: window.location.protocol === 'https:' } });
    supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }).then(({ error }) => {
      if (error) setErro('Este link não vale mais. Peça um novo, ou use "Esqueci minha senha" na tela Entrar.');
      else window.location.replace('/definir-senha');
    });
  }, []);

  return (
    <main className="cartao-entrada">
      <div className="marca-acesso"><LogoGivtec /></div>
      <h1>{erro ? 'Link não aberto' : 'Abrindo seu link…'}</h1>
      {erro ? (
        <>
          <p role="alert">{erro}</p>
          <p className="rodape-formulario"><Link href="/entrar">Ir para Entrar</Link></p>
        </>
      ) : (
        <p className="discreto" role="status">Só um instante.</p>
      )}
    </main>
  );
}
