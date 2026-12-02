'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

/** Lembra a escolha neste aparelho; o servidor lê e já desenha oculto (sem piscar o valor). */
export const COOKIE_OCULTAR = 'ocultar_valores';

export function lembrarOcultar(oculto: boolean) {
  document.cookie = `${COOKIE_OCULTAR}=${oculto ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
}

interface Estado { oculto: boolean; alternar: () => void }
export const ContextoOcultar = createContext<Estado | null>(null);

/** Um botão "Ocultar valores" para a tela inteira (painel da loja), com o mesmo cookie do Início. */
export function ProvedorOcultar({ ocultoInicial, children }: { ocultoInicial: boolean; children: ReactNode }) {
  const [oculto, setOculto] = useState(ocultoInicial);
  const alternar = () => setOculto((v) => { lembrarOcultar(!v); return !v; });
  return <ContextoOcultar.Provider value={{ oculto, alternar }}>{children}</ContextoOcultar.Provider>;
}

export function BotaoOcultar({ className }: { className?: string }) {
  const c = useContext(ContextoOcultar);
  if (!c) return null;
  return <button type="button" className={className} aria-pressed={c.oculto} onClick={c.alternar}>{c.oculto ? 'Mostrar valores' : 'Ocultar valores'}</button>;
}

/** Valor que some quando a pessoa escolhe Ocultar valores. */
export function Valor({ texto, mascara = 'R$ •••••' }: { texto: string; mascara?: string }) {
  const c = useContext(ContextoOcultar);
  return c?.oculto ? <span aria-label="Valor oculto">{mascara}</span> : <>{texto}</>;
}
