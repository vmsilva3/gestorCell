import Link from 'next/link';

/** Aviso da loja: clientes que tocaram em "Quero comprar" no link do orçamento. */
export function AvisoOrcamentos({ aceitos }: { aceitos: number }) {
  if (aceitos === 0) return null;
  return (
    <p className="aviso" role="status">
      {aceitos === 1 ? '1 cliente quer comprar pelo orçamento.' : `${aceitos} clientes querem comprar pelo orçamento.`}{' '}
      <Link href="/vendas/orcamentos">Ver orçamentos</Link>
    </p>
  );
}
