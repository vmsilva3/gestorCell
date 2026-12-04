'use client';

import { useEffect, useSyncExternalStore } from 'react';

/**
 * Ação feita, com desfazer (tela 23 do protótipo): aparece embaixo por
 * 8 segundos, sem pedir "Tem certeza?" antes. Vale para ações comuns que
 * voltam atrás (editar preço, mudar a situação da OS).
 *
 * O aviso mora fora da tela que o chamou (<AvisoFeitoArea /> fica na casca),
 * porque a OS muda de coluna no quadro e o cartão que a moveu some.
 */
export interface Aviso {
  mensagem: string;
  /** Desfaz a ação. Sem ela, o aviso aparece sem o botão. */
  desfazer?: (() => void) | undefined;
}

export const DURACAO_AVISO_MS = 8000;

let atual: (Aviso & { n: number }) | null = null;
let contador = 0;
const ouvintes = new Set<() => void>();

function avisar() { for (const o of ouvintes) o(); }

/** Mostra o aviso (troca o que estiver na tela). */
export function mostrarAviso(aviso: Aviso) {
  contador += 1;
  atual = { ...aviso, n: contador };
  avisar();
}

function fechar(n: number) {
  if (atual?.n !== n) return;
  atual = null;
  avisar();
}

function assinar(o: () => void) { ouvintes.add(o); return () => { ouvintes.delete(o); }; }

export function AvisoFeitoArea() {
  const aviso = useSyncExternalStore(assinar, () => atual, () => null);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => fechar(aviso.n), DURACAO_AVISO_MS);
    return () => clearTimeout(t);
  }, [aviso]);

  return (
    <div className="aviso-feito-area" role="status" aria-live="polite">
      {aviso ? (
        <div className="aviso-feito">
          <span>{aviso.mensagem}</span>
          {aviso.desfazer ? (
            <button type="button" onClick={() => { const d = aviso.desfazer; fechar(aviso.n); d?.(); }}>Desfazer</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Mostra o aviso ao abrir a tela (ex.: depois de finalizar a venda, que leva ao detalhe). */
export function AvisoAoAbrir({ mensagem }: { mensagem: string }) {
  useEffect(() => { mostrarAviso({ mensagem }); }, [mensagem]);
  return null;
}
