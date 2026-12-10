'use client';

import { useRef, type ReactNode } from 'react';

/** O menu do computador. A barra de rolagem só aparece enquanto ele rola. */
export function MenuLateral({ children }: { children: ReactNode }) {
  const espera = useRef<number | undefined>(undefined);
  return (
    <nav
      className="menu-lateral"
      aria-label="Menu principal"
      onScroll={(e) => {
        const menu = e.currentTarget;
        menu.classList.add('rolando');
        window.clearTimeout(espera.current);
        espera.current = window.setTimeout(() => menu.classList.remove('rolando'), 800);
      }}
    >
      {children}
    </nav>
  );
}
