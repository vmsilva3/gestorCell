import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { caminhoSeguro } from '@/lib/auth/regras.ts';
import { lerAuthId } from '@/lib/auth/sessao.ts';
import { FormularioEntrar } from './FormularioEntrar.tsx';

export const metadata: Metadata = { title: 'Entrar · GestorCell' };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string | string[]; aviso?: string | string[] }> }) {
  const { volta, aviso } = await searchParams;
  const destino = caminhoSeguro(Array.isArray(volta) ? volta[0] : volta);
  if (await lerAuthId()) redirect(destino);
  return (
    <main className="cartao-entrada">
      <div className="marca-acesso" aria-hidden="true"><span className="logo">G</span><span>GestorCell</span></div>
      <h1>Entrar</h1>
      <p className="discreto">Use o e-mail e a senha do seu acesso à loja.</p>
      {aviso === 'link' ? (
        <p className="aviso" role="status">O link expirou ou já foi usado. Entre com seu e-mail e senha.</p>
      ) : null}
      <FormularioEntrar volta={destino} />
      <div className="separador" />
      <p className="rodape-formulario">Ainda não usa o GestorCell? <Link href="/criar-conta">Criar conta da loja</Link></p>
      <p className="links-legais"><Link href="/termos">Termos de uso</Link> · <Link href="/privacidade">Privacidade</Link></p>
    </main>
  );
}
