import Link from 'next/link';

/** Alterna entre aparelhos (por IMEI) e acessórios e peças (por quantidade). */
export function AbasEstoque({ atual }: { atual: 'aparelhos' | 'produtos' }) {
  return (
    <nav aria-label="Tipo de item do estoque" className="abas-estoque">
      <Link href="/estoque" className="aba" aria-current={atual === 'aparelhos' ? 'page' : undefined}>Aparelhos</Link>
      <Link href="/estoque/produtos" className="aba" aria-current={atual === 'produtos' ? 'page' : undefined}>Acessórios e peças</Link>
    </nav>
  );
}
