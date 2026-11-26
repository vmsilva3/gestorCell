import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { lerLogin, obterSessao } from '@/lib/auth/sessao.ts';
import { FormularioSenha } from './FormularioSenha.tsx';

export const metadata: Metadata = { title: 'Criar senha · GestorCell' };

export default async function DefinirSenha() {
  if (!(await lerLogin())) redirect('/entrar');
  const s = await obterSessao();
  return (
    <main className="cartao-entrada">
      <h1>{s ? `Bem-vindo à ${s.empresaNome}` : 'Criar sua senha'}</h1>
      <p className="discreto">Crie a senha que você vai usar para entrar.</p>
      <FormularioSenha />
    </main>
  );
}
