'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { itemAtivo, type ItemMenu } from '@/lib/menu.ts';

/** Links do menu com o item da tela atual marcado (aria-current). */
export function LinksMenu({ itens, classe }: { itens: ItemMenu[]; classe: string }) {
  const ativo = itemAtivo(itens, usePathname());
  return (
    <>
      {itens.map((i) => (
        <Link key={i.href} href={i.href} className={classe} aria-current={i.href === ativo ? 'page' : undefined}>
          {i.rotulo}
        </Link>
      ))}
    </>
  );
}
