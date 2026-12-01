import Link from 'next/link';

export function AbasVendas({ atual, aceitos }: { atual: 'vendas' | 'orcamentos'; aceitos: number }) {
  return (
    <nav aria-label="Vendas e orçamentos" className="abas-estoque">
      <Link href="/vendas" className="aba" aria-current={atual === 'vendas' ? 'page' : undefined}>Vendas</Link>
      <Link href="/vendas/orcamentos" className="aba" aria-current={atual === 'orcamentos' ? 'page' : undefined}>Orçamentos{aceitos ? ` (${aceitos})` : ''}</Link>
    </nav>
  );
}
