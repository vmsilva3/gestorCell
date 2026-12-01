'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { AvisoCaixa as Dados } from '@/lib/caixa/dados.ts';

/** Aviso do caixa embaixo do menu do computador; abre a tela Caixa. */
export function AvisoCaixa({ inicial }: { inicial: Dados }) {
  const [caixa, setCaixa] = useState(inicial);
  const caminho = usePathname();
  const primeira = useRef(true);
  useEffect(() => { setCaixa(inicial); }, [inicial.desde, inicial.quem]);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    const parar = new AbortController();
    fetch('/api/caixa', { signal: parar.signal })
      .then(async (r) => { if (r.ok && !r.redirected) setCaixa((await r.json()) as Dados); })
      .catch(() => { /* sem rede: fica o último aviso */ });
    return () => parar.abort();
  }, [caminho]);
  const aberto = caixa.desde !== null;
  return (
    <Link href="/caixa" className={aberto ? 'aviso-caixa' : 'aviso-caixa fechado'} aria-current={caminho.startsWith('/caixa') ? 'page' : undefined}>
      <span className="aviso-caixa-titulo">{aberto ? 'Caixa aberto' : 'Caixa fechado'}</span>
      <span>{aberto ? `Desde ${caixa.desde}${caixa.quem ? ` · ${caixa.quem}` : ''}` : 'Clique para abrir'}</span>
    </Link>
  );
}
