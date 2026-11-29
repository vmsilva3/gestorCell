import type { Metadata } from 'next';
import Link from 'next/link';
import { hojeNoFuso } from '@gestorcell/core';
import { exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { NovaConta } from './NovaConta.tsx';

export const metadata: Metadata = { title: 'Nova conta · GestorCell' };

export default async function NovaContaPagina({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  await exigirPermissaoTela('financeiro.editar');
  const { tipo } = await searchParams;
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/financeiro" className="voltar">‹ Financeiro</Link>
        <h1>Nova conta</h1>
        <p className="discreto">Conta única, parcelada (o valor é dividido) ou que se repete todo mês (aluguel, sistema).</p>
      </header>
      <section className="painel"><NovaConta tipoInicial={tipo === 'receber' ? 'receber' : 'pagar'} hoje={hojeNoFuso()} /></section>
    </div>
  );
}
