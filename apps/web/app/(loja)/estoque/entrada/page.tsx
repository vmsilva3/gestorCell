import type { Metadata } from 'next';
import Link from 'next/link';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesDaEntrada } from '@/lib/entrada/salvar.ts';
import { FormularioEntrada } from './FormularioEntrada.tsx';

export const metadata: Metadata = { title: 'Entrada de aparelhos · GestorCell' };

export default async function Entrada() {
  const s = await exigirPermissaoTela('estoque.entrada');
  const opcoes = await comEmpresa(contexto(s), (tx) => opcoesDaEntrada(tx));
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  return (
    <div className="pagina pagina-larga">
      <header className="cabecalho-pagina">
        <Link href="/estoque" className="voltar">‹ Estoque</Link>
        <h1>Entrada de aparelhos</h1>
        <p className="discreto">Uma tela só: ao salvar, o sistema cria os aparelhos no estoque e a conta do fornecedor.</p>
      </header>
      <FormularioEntrada opcoes={{ fornecedores: opcoes.fornecedores, modelos: opcoes.modelos }} hoje={hoje} />
    </div>
  );
}
