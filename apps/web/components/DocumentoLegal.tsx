import Link from 'next/link';
import type { ReactNode } from 'react';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';
import { versaoPorExtenso } from '@/lib/termos/regras.ts';

/**
 * Página pública de um documento legal (Termos de uso, Política de
 * privacidade). Abre sem login.
 */
export function DocumentoLegal({ titulo, resumo, outro, children }: {
  titulo: string;
  resumo: string;
  outro: { href: string; rotulo: string };
  children: ReactNode;
}) {
  return (
    <main className="documento-legal">
      <div className="marca-acesso"><LogoGivtec /></div>
      <h1>{titulo}</h1>
      <p className="discreto">Versão de {versaoPorExtenso()}. {resumo}</p>
      {children}
      <div className="separador" />
      <p className="rodape-formulario">
        <Link href={outro.href}>{outro.rotulo}</Link> · <Link href="/criar-conta">Criar conta da loja</Link> · <Link href="/entrar">Entrar</Link>
      </p>
    </main>
  );
}
