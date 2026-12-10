'use client';

import { useId, useSyncExternalStore } from 'react';
import { CHAVE_TEMA, EVENTO_TEMA, normalizarTema, PREFERENCIAS_TEMA, ROTULO_TEMA, type PreferenciaTema } from '@/lib/tema/regras.ts';

declare global {
  interface Window { gestorcellTema?: (escolha: PreferenciaTema) => void }
}

let escolhaNaTela: PreferenciaTema = 'automatico';

function ler(): PreferenciaTema {
  try { return normalizarTema(localStorage.getItem(CHAVE_TEMA)); } catch { return escolhaNaTela; }
}

function assinar(avisar: () => void) {
  window.addEventListener(EVENTO_TEMA, avisar);
  return () => window.removeEventListener(EVENTO_TEMA, avisar);
}

/**
 * "Automático / Claro / Escuro", lembrado no aparelho. `compacto` é a lista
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
    <fieldset className="seletor-tema">
      <legend>Tema</legend>
      <div className="opcoes-tema">
        {PREFERENCIAS_TEMA.map((p) => (
          <label key={p}>
            <input type="radio" name={nome} value={p} checked={atual === p} onChange={() => escolher(p)} />
            <span>{ROTULO_TEMA[p]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
