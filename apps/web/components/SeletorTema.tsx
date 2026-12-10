'use client';

import { useId, useSyncExternalStore, type ReactNode } from 'react';
import { CHAVE_TEMA, EVENTO_TEMA, normalizarTema, PREFERENCIAS_TEMA, ROTULO_TEMA, type PreferenciaTema } from '@/lib/tema/regras.ts';

declare global {
  interface Window { gestorcellTema?: (escolha: PreferenciaTema) => void }
}

const ICONE_TEMA: Record<PreferenciaTema, ReactNode> = {
  automatico: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  claro: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19" /></>,
  escuro: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
};

let escolhaNaTela: PreferenciaTema = 'automatico';

function ler(): PreferenciaTema {
  try { return normalizarTema(localStorage.getItem(CHAVE_TEMA)); } catch { return escolhaNaTela; }
}

function assinar(avisar: () => void) {
  window.addEventListener(EVENTO_TEMA, avisar);
  return () => window.removeEventListener(EVENTO_TEMA, avisar);
}

/**
 * "Automático / Claro / Escuro", lembrado no aparelho: pílula de ícones no menu
 * do computador e três cartões no "Mais" (o CSS decide). `compacto` é a lista
 * suspensa do topo do celular, para quem não tem o menu "Mais".
 */
export function SeletorTema({ compacto = false }: { compacto?: boolean }) {
  const atual = useSyncExternalStore(assinar, ler, () => 'automatico' as const);
  const nome = useId();
  const escolher = (p: PreferenciaTema) => { escolhaNaTela = p; window.gestorcellTema?.(p); };

  if (compacto) {
    return (
      <select className="tema-compacto" aria-label="Tema" value={atual} onChange={(e) => escolher(normalizarTema(e.target.value))}>
        {PREFERENCIAS_TEMA.map((p) => <option key={p} value={p}>{ROTULO_TEMA[p]}</option>)}
      </select>
    );
  }
  return (
    <div className="seletor-tema" role="radiogroup" aria-label="Tema">
      <span className="titulo-tema" aria-hidden="true">Tema</span>
      <div className="opcoes-tema" data-atual={atual}>
        <i aria-hidden="true" />
        {PREFERENCIAS_TEMA.map((p) => (
          <label key={p} title={ROTULO_TEMA[p]}>
            <input type="radio" name={nome} value={p} checked={atual === p} onChange={() => escolher(p)} />
            <span>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONE_TEMA[p]}</svg>
              <em>{ROTULO_TEMA[p]}</em>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
