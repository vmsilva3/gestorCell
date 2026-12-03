import Link from 'next/link';

/** Abas do Estoque: aparelhos (IMEI ou série), produtos por quantidade (acessórios, peças e outros) e inventário. */
export function AbasEstoque({ atual }: { atual: 'aparelhos' | 'produtos' | 'inventario' }) {
  return (
    <nav aria-label="Tipo de item do estoque" className="abas-estoque">
      <Link href="/estoque" className="aba" aria-current={atual === 'aparelhos' ? 'page' : undefined}>Aparelhos</Link>
      <Link href="/estoque/produtos" className="aba" aria-current={atual === 'produtos' ? 'page' : undefined}>Produtos</Link>
      <Link href="/estoque/inventario" className="aba" aria-current={atual === 'inventario' ? 'page' : undefined}>Inventário</Link>
    </nav>
  );
}
