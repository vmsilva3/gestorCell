'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { BotaoSuporte } from '@/components/Suporte.tsx';
import { enviarErro } from '@/lib/erros/enviar.ts';
import { ENDERECO_ASSINATURA, useAssinatura } from '@/components/AvisoAssinatura.tsx';

// Erro inesperado numa tela da loja: o menu continua, para seguir trabalhando
// em outra tela. O código (digest) acha o erro no log do servidor.
export default function ErroNaLoja({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { enviarErro(error); }, [error]);
  const { soLeitura, podeCuidar } = useAssinatura();
  if (soLeitura) {
    // a ação que grava foi recusada pela trava da assinatura (exigirPermissao)
    return (
      <div className="pagina">
        <section className="painel tela-erro" role="alert">
          <h1>A loja está só para ver e exportar</h1>
          <p>Enquanto a assinatura não estiver em dia, dá para consultar e exportar os dados, mas não para registrar nada novo. Nada foi apagado.</p>
          {podeCuidar ? null : <p>Avise quem cuida da conta da loja.</p>}
          {error.digest ? <p className="discreto numero">Código: {error.digest}</p> : null}
          <div className="sem-resultado-acoes tela-erro-acoes">
            {podeCuidar ? <Link href={ENDERECO_ASSINATURA} className="botao-principal botao-pequeno">Ir para Assinatura</Link> : null}
            <Link href="/" className="botao-neutro botao-pequeno">Ir para o Início</Link>
          </div>
        </section>
      </div>
    );
  }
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
