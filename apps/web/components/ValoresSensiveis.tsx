'use client';

import { useState, type ReactNode } from 'react';

/**
 * Lucro e custo ficam ocultos por padrão quando a tela pode estar virada para
 * o cliente (especificação, seção 11), com botão Mostrar.
 */
export function ValoresSensiveis({ children, rotulo }: { children: ReactNode; rotulo: string }) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="valores-sensiveis" data-visivel={visivel ? 'sim' : 'nao'}>
      <button type="button" className="botao-neutro botao-pequeno" aria-pressed={visivel} onClick={() => setVisivel((v) => !v)}>
        {visivel ? `Ocultar ${rotulo}` : `Mostrar ${rotulo}`}
      </button>
      {children}
    </div>
  );
}

/** Valor que só aparece quando o ValoresSensiveis em volta está visível. */
export function Sensivel({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="sensivel-valor">{children}</span>
      <span className="sensivel-oculto" aria-label="Valor oculto">•••</span>
    </>
  );
}
