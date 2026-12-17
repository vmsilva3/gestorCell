'use client';

import Link from 'next/link';
import { createContext, useContext, type ReactNode } from 'react';
import type { FaixaAssinatura } from '@/lib/cobranca/tela.ts';

// A assinatura na casca (C5): a faixa no topo das telas e, para a tela de
// erro, se a loja está só para ver e exportar (a ação recusada cai nela).

export interface AssinaturaNaCasca { faixa: FaixaAssinatura | null; soLeitura: boolean; podeCuidar: boolean }

const Contexto = createContext<AssinaturaNaCasca>({ faixa: null, soLeitura: false, podeCuidar: false });

export const ENDERECO_ASSINATURA = '/configuracoes?aba=assinatura';

export function ProvedorAssinatura({ valor, children }: { valor: AssinaturaNaCasca; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAssinatura(): AssinaturaNaCasca {
  return useContext(Contexto);
}

export function FaixaDaAssinatura() {
  const { faixa } = useAssinatura();
  if (!faixa) return null;
  return (
    <div className={`faixa-assinatura faixa-assinatura-${faixa.tom}`} role="status">
      <p>{faixa.texto}</p>
      {faixa.link ? <Link href={ENDERECO_ASSINATURA} className="botao-neutro botao-pequeno">{faixa.link.rotulo}</Link> : null}
    </div>
  );
}
