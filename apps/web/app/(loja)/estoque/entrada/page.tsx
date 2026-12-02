import type { Metadata } from 'next';
import Link from 'next/link';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { caixaAbertoId } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesDaEntrada } from '@/lib/entrada/salvar.ts';
import { lerMapa } from '@/lib/importacao/dados.ts';
import { FormularioEntrada } from './FormularioEntrada.tsx';

export const metadata: Metadata = { title: 'Entrada de aparelhos · GestorCell' };

export default async function Entrada({ searchParams }: { searchParams: Promise<{ importar?: string }> }) {
  const s = await exigirPermissaoTela('estoque.entrada');
  const [opcoes, mapaPlanilha, caixa] = await comEmpresa(contexto(s), async (tx) =>
    [await opcoesDaEntrada(tx), await lerMapa(tx, 'entrada_aparelhos'), await caixaAbertoId(tx)] as const);
  const { importar } = await searchParams;
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  return (
    <div className="pagina pagina-larga">
      <header className="cabecalho-pagina">
        <Link href="/estoque" className="voltar">‹ Estoque</Link>
        <h1>Entrada de aparelhos</h1>
        <p className="discreto">Uma tela só: ao salvar, o sistema cria o estoque, a compra e a conta a pagar.</p>
      </header>
      <FormularioEntrada opcoes={{ fornecedores: opcoes.fornecedores, modelos: opcoes.modelos, marcas: opcoes.marcas }} hoje={hoje} mapaPlanilha={mapaPlanilha} abrirImportar={importar === '1'} caixaAberto={caixa !== null} />
    </div>
  );
}
