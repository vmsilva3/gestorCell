import type { Metadata } from 'next';
import Link from 'next/link';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { categoriasDaLoja } from '@/lib/produtos/dados.ts';
import { FormularioNovoProduto } from '../Formularios.tsx';

export const metadata: Metadata = { title: 'Novo produto · GestorCell' };

export default async function NovoProduto({ searchParams }: { searchParams: Promise<{ nome?: string | string[] }> }) {
  const s = await exigirPermissaoTela('estoque.entrada');
  const categorias = await comEmpresa(contexto(s), (tx) => categoriasDaLoja(tx));
  const bruto = (await searchParams).nome;
  // veio do Vender ("Cadastrar … como produto"): já preenche o nome buscado
  const nome = ((Array.isArray(bruto) ? bruto[0] : bruto) ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/estoque/produtos" className="voltar">‹ Produtos</Link>
        <h1>Novo produto</h1>
        <p className="discreto">Acessório, peça ou outro produto que a loja venda, controlado por quantidade (sem IMEI).</p>
      </header>
      <section className="painel" aria-label="Dados do produto"><FormularioNovoProduto categorias={categorias} nome={nome} /></section>
    </div>
  );
}
