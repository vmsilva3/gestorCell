'use client';

import { useEffect, useId, useRef, useState } from 'react';

/** Avisa os outros ⓘ que um abriu: só um balão aberto por vez. */
const ABRIU = 'explicacao-cartao:abriu';

/**
 * ⓘ do cartão: balão suspenso que diz o que entra no total, sem empurrar a tela.
 * Abre ao passar o mouse, ao tocar ou pelo teclado; fecha tocando fora, com Esc
 * ou no próprio ⓘ. Os valores chegam prontos; os centavos só dão a proporção da barra.
 */
export function ExplicacaoCartao({ nome, frase, vencido, aVencer, ate }: {
  nome: string; frase: string; vencido: { centavos: number; texto: string }; aVencer: { centavos: number; texto: string }; ate: string;
}) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const fixo = useRef(false); // aberto por clique ou toque: não fecha quando o mouse sai
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const raiz = useRef<HTMLSpanElement>(null);

  function abrir() {
    clearTimeout(espera.current);
    document.dispatchEvent(new CustomEvent(ABRIU, { detail: id }));
    setAberto(true);
  }
  function fechar() {
    clearTimeout(espera.current);
    fixo.current = false;
    setAberto(false);
  }

  useEffect(() => {
    if (!aberto) return;
    const outro = (e: Event) => { if ((e as CustomEvent<string>).detail !== id) fechar(); };
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) fechar(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    document.addEventListener(ABRIU, outro);
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener(ABRIU, outro);
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto, id]);

  useEffect(() => () => clearTimeout(espera.current), []);

  return (
    <span
      ref={raiz}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') abrir(); }}
      onPointerLeave={(e) => {
        // o tempo de espera deixa o mouse atravessar do ⓘ até o balão
        if (e.pointerType === 'mouse' && !fixo.current) espera.current = setTimeout(fechar, 200);
      }}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) fechar(); }}
    >
      <button
        type="button" className="botao-explicacao" aria-label={`O que é o valor ${nome}`} aria-expanded={aberto} aria-controls={id}
        onClick={() => { if (fixo.current) fechar(); else { abrir(); fixo.current = true; } }}
        onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) abrir(); }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor">
          <circle cx="9" cy="9" r="7.5" strokeWidth="1.5" />
          <path d="M9 8.25v4.25" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9" cy="5.6" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      </button>
      <span id={id} className="balao-explicacao" data-aberto={aberto || undefined}>
        <span className="balao-frase">{frase}</span>
        {vencido.centavos + aVencer.centavos > 0 ? (
          <span className="balao-barra" aria-hidden="true">
            {vencido.centavos > 0 ? <span className="balao-vencido" style={{ flexGrow: vencido.centavos }} /> : null}
            {aVencer.centavos > 0 ? <span className="balao-a-vencer" style={{ flexGrow: aVencer.centavos }} /> : null}
          </span>
        ) : null}
        <span className="balao-linha"><span className="balao-ponto balao-vencido" />Já vencido: <strong className="numero">{vencido.texto}</strong></span>
        <span className="balao-linha"><span className="balao-ponto balao-a-vencer" />Vence até {ate}: <strong className="numero">{aVencer.texto}</strong></span>
        <span className="balao-nota">Conta paga em parte entra só com o que falta. Pagas e canceladas não entram.</span>
      </span>
    </span>
  );
}
