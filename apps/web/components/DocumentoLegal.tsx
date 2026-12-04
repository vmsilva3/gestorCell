import Link from 'next/link';
import type { ReactNode } from 'react';
import { versaoPorExtenso } from '@/lib/termos/regras.ts';

/**
 * Página pública de um documento legal (Termos de uso, Política de
 * privacidade). Abre sem login. Enquanto o texto não passar pelo advogado,
 * mostra a faixa de rascunho.
 */
export function DocumentoLegal({ titulo, resumo, outro, children }: {
  titulo: string;
  resumo: string;
  outro: { href: string; rotulo: string };
  children: ReactNode;
}) {
  return (
    <main className="documento-legal">
      <div className="marca-acesso" aria-hidden="true"><span className="logo">G</span><span>GestorCell</span></div>
      <p className="aviso documento-rascunho" role="note">
        <strong>Rascunho em revisão jurídica.</strong> Este texto ainda passa por advogado antes do uso com lojas
        e clientes reais. Os trechos marcados como “A definir” dependem de decisão do dono do produto.
      </p>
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

/** Trecho que depende de decisão do dono do produto: aparece destacado no rascunho. */
export function ADefinir({ children }: { children: ReactNode }) {
  return <mark className="a-definir">A definir: {children}</mark>;
}
