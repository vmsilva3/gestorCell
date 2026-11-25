import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { lerAuthId } from '@/lib/auth/sessao.ts';
import { FormularioCriarConta } from './FormularioCriarConta.tsx';

export const metadata: Metadata = { title: 'Criar conta · GestorCell' };

export default async function CriarConta() {
  if (await lerAuthId()) redirect('/');
  return (
    <main className="cartao-entrada">
      <h1>Criar conta da loja</h1>
      <p className="discreto">Você vira o dono da conta e depois convida sua equipe.</p>
      <FormularioCriarConta />
    </main>
  );
}
