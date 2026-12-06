'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { BotaoSuporte } from '@/components/Suporte.tsx';
import { enviarErro } from '@/lib/erros/enviar.ts';

// Erro inesperado numa tela da loja: o menu continua, para seguir trabalhando
// em outra tela. O código (digest) acha o erro no log do servidor.
export default function ErroNaLoja({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { enviarErro(error); }, [error]);
  return (
    <div className="pagina">
      <section className="painel tela-erro" role="alert">
        <h1>Não deu para abrir esta tela</h1>
        <p>Confira a internet e tente de novo. O que já foi salvo continua salvo. Se o erro voltar, avise o suporte com o código abaixo.</p>
        {error.digest ? <p className="discreto numero">Código: {error.digest}</p> : null}
        <div className="sem-resultado-acoes tela-erro-acoes">
          <button type="button" className="botao-principal botao-pequeno" onClick={reset}>Tentar de novo</button>
          <Link href="/" className="botao-neutro botao-pequeno">Ir para o Início</Link>
          <BotaoSuporte classe="botao-neutro botao-pequeno" codigo={error.digest} />
        </div>
      </section>
    </div>
  );
}
