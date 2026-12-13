import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormSair } from '@/components/FormSair.tsx';
import { lerAuthId, obterSessao } from '@/lib/auth/sessao.ts';

export const metadata: Metadata = { title: 'Cadastro recebido · GestorCell' };

// Tela nova (não existe no protótipo): segue o visual das telas de entrada.
// A loja criada pelo "Criar conta" espera aqui até quem administra o
// GestorCell aprovar (B7). Loja já liberada vai direto para o Início.
export default async function AguardandoLiberacao() {
  if (!(await lerAuthId())) redirect('/entrar');
  const sessao = await obterSessao();
  if (!sessao) redirect('/concluir-cadastro');
  if (sessao.situacao === 'liberada') redirect('/');
  const recusada = sessao.situacao === 'recusada';
  return (
    <main className="cartao-entrada">
      {recusada ? (
        <>
          <h1>Cadastro não aprovado</h1>
          <p className="discreto">
            Não conseguimos liberar a loja {sessao.empresaNome} no beta agora. Se você acha que foi engano,
            fale com a gente: podemos rever o cadastro.
          </p>
        </>
      ) : (
        <>
          <h1>Recebemos seu cadastro</h1>
          <p className="discreto">
            A loja {sessao.empresaNome} foi criada. Agora conferimos o cadastro e liberamos o acesso.
            Assim que estiver liberada, é só entrar de novo que o sistema abre.
          </p>
          <Link href="/" className="botao-principal botao-link">Ver se já foi liberada</Link>
        </>
      )}
      <div className="separador" />
      <FormSair>
        <button type="submit" className="botao-neutro">Sair</button>
      </FormSair>
    </main>
  );
}
