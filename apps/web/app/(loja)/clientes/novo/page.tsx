import type { Metadata } from 'next';
import Link from 'next/link';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { FormCliente } from '../FormCliente.tsx';

export const metadata: Metadata = { title: 'Novo cliente · GestorCell' };

export default async function NovoCliente() {
  const s = await exigirPermissaoTela('clientes.editar');
  const origens = await comEmpresa(contexto(s), (tx) => opcoesAtivas(tx, 'origem_cliente'));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/clientes" className="voltar">‹ Clientes</Link>
        <h1>Novo cliente</h1>
        <p className="discreto">Só nome e WhatsApp são obrigatórios. O aniversário entra na lista de aniversariantes.</p>
      </header>
      <section className="painel"><FormCliente origens={origens} /></section>
    </div>
  );
}
