import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { caminhoSeguro } from '@/lib/auth/regras.ts';
import { lerAuthId } from '@/lib/auth/sessao.ts';
import { FormularioEntrar } from './FormularioEntrar.tsx';

export const metadata: Metadata = { title: 'Entrar · GestorCell' };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string | string[] }> }) {
  const { volta } = await searchParams;
  const destino = caminhoSeguro(Array.isArray(volta) ? volta[0] : volta);
  if (await lerAuthId()) redirect(destino);
  return (
    <main className="cartao-entrada">
      <h1>Entrar no GestorCell</h1>
      <p className="discreto">Use o e-mail e a senha do seu acesso à loja.</p>
      <FormularioEntrar volta={destino} />
    </main>
  );
}
