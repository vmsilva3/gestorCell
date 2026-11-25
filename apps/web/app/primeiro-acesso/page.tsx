import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { sair } from '@/lib/auth/acoes.ts';
import { lerAuthId, obterSessao } from '@/lib/auth/sessao.ts';

export const metadata: Metadata = { title: 'Primeiro acesso · GestorCell' };

// O cadastro da loja chega na próxima parte da etapa 1b. Por enquanto, esta
// tela só explica a situação de quem tem login mas nenhuma loja ligada a ele.
export default async function PrimeiroAcesso() {
  if (!(await lerAuthId())) redirect('/entrar');
  if (await obterSessao()) redirect('/');
  return (
    <main className="cartao-entrada">
      <h1>Seu login ainda não está ligado a uma loja</h1>
      <p>Se você trabalha numa loja que já usa o GestorCell, peça ao dono para cadastrar seu e-mail em Configurações, Usuários.</p>
      <form action={sair}>
        <button type="submit" className="botao-neutro">Sair</button>
      </form>
    </main>
  );
}
