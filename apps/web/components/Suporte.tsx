'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { linkSuporte, type QuemPede } from '@/lib/suporte/regras.ts';
import { Icone } from './Icone.tsx';

// O número vem da variável SUPORTE_WHATSAPP, lida no servidor (Casca) e
// passada aqui: as telas de erro rodam no navegador e não leem variável.
type Suporte = { numero: string; loja: string; usuario: string } | null;
const Contexto = createContext<Suporte>(null);

export function SuporteDaLoja({ numero, loja, usuario, children }: { numero: string | null; loja: string; usuario: string; children: ReactNode }) {
  return <Contexto.Provider value={numero ? { numero, loja, usuario } : null}>{children}</Contexto.Provider>;
}

/** Link do suporte com a mensagem pronta, ou null quando não há número. */
export function useLinkSuporte(codigo?: string | null): string | null {
  const s = useContext(Contexto);
  if (!s) return null;
  const quem: QuemPede = { loja: s.loja, usuario: s.usuario, codigo };
  return linkSuporte(s.numero, quem);
}

/** "Falar com o suporte": some sozinho sem a variável. */
export function BotaoSuporte({ classe, codigo, icone = false, soIcone = false }: { classe: string; codigo?: string | null | undefined; icone?: boolean; soIcone?: boolean }) {
  const link = useLinkSuporte(codigo);
  if (!link) return null;
  return (
    <a href={link} target="_blank" rel="noopener noreferrer" className={classe} aria-label={soIcone ? 'Falar com o suporte' : undefined}>
      {icone || soIcone ? <Icone nome="suporte" /> : null}
      {soIcone ? null : <span className="rotulo-menu">Falar com o suporte</span>}
    </a>
  );
}
