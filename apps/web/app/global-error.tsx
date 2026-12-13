'use client';

import { useEffect } from 'react';
import { enviarErro } from '@/lib/erros/enviar.ts';

import { SCRIPT_TEMA } from '@/lib/tema/regras.ts';
import './globais.css';

// Erro no layout raiz: substitui a página inteira, por isso tem html e body.
export default function ErroGlobal({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { enviarErro(error); }, [error]);
  return (
    <html lang="pt-BR" translate="no" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} /></head>
      <body>
        <main className="cartao-entrada" role="alert">
          <h1>O GestorCell não conseguiu abrir</h1>
          <p>Tente de novo em instantes. Se continuar, avise o suporte com o código abaixo.</p>
          {error.digest ? <p className="discreto numero">Código: {error.digest}</p> : null}
          <button type="button" className="botao-principal" onClick={reset}>Tentar de novo</button>
        </main>
      </body>
    </html>
  );
}
