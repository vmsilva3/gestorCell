import type { Metadata } from 'next';
import Link from 'next/link';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarMaquininhas } from '@/lib/maquininhas/dados.ts';
import { PainelMaquininhas } from './PainelMaquininhas.tsx';

export const metadata: Metadata = { title: 'Maquininhas · GestorCell' };

export default async function Maquininhas() {
  const s = await exigirPermissaoTela('config.loja');
  const lista = await comEmpresa(contexto(s), (tx) => listarMaquininhas(tx));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/configuracoes?aba=maquininhas" className="voltar">‹ Configurações</Link>
        <h1>Maquininhas</h1>
        <p className="discreto">Taxas do débito e de cada parcela do crédito. A calculadora de cobrança e o PDV usam estas taxas.</p>
      </header>
      <PainelMaquininhas lista={lista} />
    </div>
  );
}
