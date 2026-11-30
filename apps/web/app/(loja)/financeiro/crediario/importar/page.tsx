import type { Metadata } from 'next';
import Link from 'next/link';
import { hojeNoFuso } from '@gestorcell/core';
import { exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { ImportarCrediario } from './ImportarCrediario.tsx';

export const metadata: Metadata = { title: 'Importar crediário · GestorCell' };

export default async function ImportarCrediarioPagina() {
  await exigirPermissaoTela('financeiro.editar');
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/financeiro/crediario" className="voltar">‹ Crediário</Link>
        <h1>Importar crediário</h1>
        <p className="discreto">Traga as parcelas que os clientes ainda devem, do sistema antigo ou do caderno. Uma linha por parcela em aberto: cliente, vencimento e valor. Não precisa cadastrar o aparelho nem refazer a venda: as parcelas entram direto no Crediário, sem mexer no estoque, no caixa ou nas vendas do mês.</p>
      </header>
      <ImportarCrediario hoje={hojeNoFuso()} />
    </div>
  );
}
