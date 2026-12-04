'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { Calculadora } from './Calculadora.tsx';

/** A calculadora num painel lateral do Vender, sem sair da venda (protótipo: Calculadora). */
export function CalculadoraPainel({ fechar, ...props }: ComponentProps<typeof Calculadora> & { fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="painel-troca painel-calculadora" aria-labelledby="t-painel-calculadora" onCancel={(e) => { e.preventDefault(); fechar(); }}>
      <div className="painel-troca-topo">
        <div>
          <h2 id="t-painel-calculadora">Calculadora de cobrança</h2>
          <p className="discreto">Digite quanto quer receber e veja quanto cobrar em cada forma, já com a taxa da maquininha.</p>
        </div>
        <button type="button" className="fechar-painel" aria-label="Fechar e voltar para a venda" onClick={fechar}>×</button>
      </div>
      <Calculadora {...props} />
    </dialog>
  );
}
