import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';
import { lerAuthId } from '@/lib/auth/sessao.ts';
import { FormularioCriarConta } from './FormularioCriarConta.tsx';
import { enderecoCompleto } from '@/lib/site/endereco.ts';

export const metadata: Metadata = {
  title: 'Criar conta · Givtec',
  description: 'Crie a conta da sua loja de celular no Givtec: 7 dias grátis para testar, sem cartão.',
  alternates: { canonical: enderecoCompleto('/criar-conta') },
};

export default async function CriarConta() {
  if (await lerAuthId()) redirect('/');
  return (
    <main className="cartao-entrada tela-criar-conta">
      <div className="marca-acesso"><LogoGivtec /></div>
      <h1>Criar conta da loja</h1>
      <p className="discreto">São 7 dias grátis, sem cartão. Você vira o dono da conta e depois convida sua equipe.</p>
      <FormularioCriarConta />
      <p className="links-legais">
        {/* <a> e não <Link>: a página de venda é um arquivo pronto, fora das telas do app */}
        <a href="/">Site do Givtec</a> <Link href="/termos">Termos de uso</Link> <Link href="/privacidade">Privacidade</Link>
      </p>
    </main>
  );
}
