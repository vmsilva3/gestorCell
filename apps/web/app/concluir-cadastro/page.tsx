import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FormSair } from '@/components/FormSair.tsx';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';
import { lerLogin, obterSessao } from '@/lib/auth/sessao.ts';
import { lerDadosGuardados } from '@/lib/cadastro/regras.ts';
import { dataDoAceite, lerAceiteGuardado } from '@/lib/termos/regras.ts';
import { FormularioConcluir } from './FormularioConcluir.tsx';

export const metadata: Metadata = { title: 'Criar sua loja · Givtec' };

export default async function ConcluirCadastro() {
  const login = await lerLogin();
  if (!login) redirect('/entrar');
  if (await obterSessao()) redirect('/');
  const guardados = lerDadosGuardados(login.metadados);
  const aceite = lerAceiteGuardado(login.metadados, new Date());
  return (
    <main className="cartao-entrada">
      <div className="marca-acesso"><LogoGivtec /></div>
      <h1>Falta criar sua loja</h1>
      <p className="discreto">Confira os dados. Você poderá mudar depois em Configurações. Os 7 dias grátis começam quando a loja for criada, sem cartão.</p>
      <FormularioConcluir inicial={guardados} aceitoEm={aceite ? dataDoAceite(aceite.aceito_em) : null} />
      <div className="separador" />
      <p className="discreto">Trabalha numa loja que já usa o Givtec? Peça ao dono para cadastrar seu e-mail em Configurações, Usuários.</p>
      <FormSair>
        <button type="submit" className="botao-neutro">Sair</button>
      </FormSair>
    </main>
  );
}
