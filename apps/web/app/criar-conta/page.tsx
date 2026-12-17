import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { lerAuthId } from '@/lib/auth/sessao.ts';
import { FormularioCriarConta } from './FormularioCriarConta.tsx';

export const metadata: Metadata = { title: 'Criar conta · Givtec' };

export default async function CriarConta() {
  if (await lerAuthId()) redirect('/');
  return (
    <main className="cartao-entrada">
      <h1>Criar conta da loja</h1>
      <p className="discreto">São 7 dias grátis, sem cartão. Você vira o dono da conta e depois convida sua equipe.</p>
      <FormularioCriarConta />
      <p className="links-legais"><Link href="/termos">Termos de uso</Link> · <Link href="/privacidade">Privacidade</Link></p>
    </main>
  );
}
