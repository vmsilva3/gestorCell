import type { Metadata } from 'next';
import Link from 'next/link';
import { exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { FormularioNovoProduto } from '../Formularios.tsx';

export const metadata: Metadata = { title: 'Novo produto · GestorCell' };

export default async function NovoProduto() {
  await exigirPermissaoTela('estoque.entrada');
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/estoque/produtos" className="voltar">‹ Acessórios e peças</Link>
        <h1>Novo produto</h1>
        <p className="discreto">Acessório ou peça controlado por quantidade (sem IMEI).</p>
      </header>
      <section className="painel" aria-label="Dados do produto"><FormularioNovoProduto /></section>
    </div>
  );
}
