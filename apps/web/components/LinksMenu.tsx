'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { itemAtivo, type ItemMenu } from '@/lib/menu.ts';
import { Icone } from './Icone.tsx';

/** Marca o item tocado na hora, enquanto a próxima tela carrega. */
function Carregando() {
  const { pending } = useLinkStatus();
  return <span className={pending ? 'indicador-carregando ativo' : 'indicador-carregando'} aria-hidden="true" />;
}

/** Links do menu com ícone e o item da tela atual marcado (aria-current). */
export function LinksMenu({ itens, classe, aoNavegar }: { itens: ItemMenu[]; classe: string; aoNavegar?: () => void }) {
  const ativo = itemAtivo(itens, usePathname());
  return (
    <>
      {itens.map((i) => (
        <Link key={i.href} href={i.href} className={classe} aria-current={i.href === ativo ? 'page' : undefined} {...(aoNavegar ? { onClick: aoNavegar } : {})}>
          <Icone nome={i.icone} />
          <span className="rotulo-menu">{i.rotulo}</span>
          <Carregando />
        </Link>
      ))}
    </>
  );
}
