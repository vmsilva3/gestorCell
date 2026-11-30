import type { Metadata } from 'next';
import Link from 'next/link';
import { hojeNoFuso } from '@gestorcell/core';
import { exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { ImportarClientes } from './ImportarClientes.tsx';

export const metadata: Metadata = { title: 'Importar clientes · GestorCell' };

export default async function ImportarClientesPagina() {
  await exigirPermissaoTela('clientes.editar');
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/clientes" className="voltar">‹ Clientes</Link>
        <h1>Importar clientes</h1>
        <p className="discreto">Traga os clientes do sistema antigo ou da sua agenda: uma planilha com pelo menos o nome. Quem já está cadastrado (mesmo WhatsApp ou CPF) fica como está.</p>
      </header>
      <ImportarClientes hoje={hojeNoFuso()} />
    </div>
  );
}
