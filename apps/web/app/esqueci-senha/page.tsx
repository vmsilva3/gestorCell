import type { Metadata } from 'next';
import Link from 'next/link';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';
import { FormularioEsqueci } from './FormularioEsqueci.tsx';

export const metadata: Metadata = { title: 'Criar nova senha · Givtec' };

export default function EsqueciSenha() {
  return (
    <main className="cartao-entrada">
      <div className="marca-acesso"><LogoGivtec /></div>
      <h1>Criar nova senha</h1>
      <FormularioEsqueci />
      <p className="links-legais">
        {/* <a> e não <Link>: a página de venda é um arquivo pronto, fora das telas do app */}
        <a href="/">Site do Givtec</a> <Link href="/termos">Termos de uso</Link> <Link href="/privacidade">Privacidade</Link>
      </p>
    </main>
  );
}
