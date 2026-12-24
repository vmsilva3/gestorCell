'use client';

import Link, { useLinkStatus } from 'next/link';

function Rotulo() {
  const { pending } = useLinkStatus();
  return <span aria-live="polite">{pending ? 'Carregando…' : 'Ver mais vendas'}</span>;
}

/** Aumenta a lista no mesmo lugar: não rola para o topo nem enche o "voltar". */
export function VerMais({ href }: { href: string }) {
  return <Link href={href} replace scroll={false} prefetch={false} className="botao-neutro ver-mais-vendas"><Rotulo /></Link>;
}
