'use client';

import { useEffect } from 'react';
import { enviarErro } from '@/lib/erros/enviar.ts';

// Erro inesperado numa tela. Em produção o Next esconde a mensagem técnica;
// mostramos o código (digest) para achar o erro no log do servidor.
export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { enviarErro(error); }, [error]);
  return (
    <main className="cartao-entrada" role="alert">
      <h1>Algo deu errado nesta tela</h1>
      <p>Tente de novo. Se continuar, avise o suporte com o código abaixo.</p>
      {error.digest ? <p className="discreto numero">Código: {error.digest}</p> : null}
      <button type="button" className="botao-principal" onClick={reset}>Tentar de novo</button>
    </main>
  );
}
