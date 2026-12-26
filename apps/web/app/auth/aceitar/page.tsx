import type { Metadata } from 'next';
import Link from 'next/link';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';
import { textoDoLink, tipoDeLink, tokenValido } from '@/lib/auth/aceite-link.ts';

export const metadata: Metadata = { title: 'Aceitar · Givtec', robots: { index: false } };

/**
 * Destino do link dos e-mails de convite, confirmação e nova senha (B5).
 * Abrir o link só mostra esta tela: o token só é gasto quando a pessoa toca em
 * "Aceitar" (POST em /auth/confirmar). Assim antivírus e leitores de e-mail,
 * que abrem os links sozinhos, não consomem o convite.
 */
export default async function Aceitar({ searchParams }: { searchParams: Promise<{ token_hash?: string | string[]; type?: string | string[] }> }) {
  const { token_hash, type } = await searchParams;
  const tipo = tipoDeLink(type);
  if (!tokenValido(token_hash) || !tipo) {
    return (
      <main className="cartao-entrada">
        <div className="marca-acesso"><LogoGivtec /></div>
        <h1>Link não aberto</h1>
        <p role="alert">Este link está incompleto. Peça um novo para quem convidou, ou use "Esqueci minha senha" na tela Entrar.</p>
        <p className="rodape-formulario"><Link href="/entrar">Ir para Entrar</Link></p>
      </main>
    );
  }
  const t = textoDoLink(tipo);
  return (
    <main className="cartao-entrada">
      <div className="marca-acesso"><LogoGivtec /></div>
      <h1>{t.titulo}</h1>
      <p className="discreto">{t.explicacao}</p>
      <form method="post" action="/auth/confirmar">
        <input type="hidden" name="token_hash" value={token_hash} />
        <input type="hidden" name="type" value={tipo} />
        <button type="submit" className="botao-principal">{t.botao}</button>
      </form>
    </main>
  );
}
