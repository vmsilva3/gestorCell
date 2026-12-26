import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormSair } from '@/components/FormSair.tsx';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';
import { lerAuthId, obterSessao } from '@/lib/auth/sessao.ts';
import { linkSuporte } from '@/lib/suporte/regras.ts';

export const metadata: Metadata = { title: 'Cadastro recebido · Givtec' };

// Tela nova (não existe no protótipo): segue o visual das telas de entrada.
// Desde a C6 a loja nova já entra liberada; aqui ficam a loja recusada por
// quem administra o Givtec e as antigas que ainda esperam aprovação (B7).
// Loja liberada vai direto para o Início.
export default async function AguardandoLiberacao() {
  if (!(await lerAuthId())) redirect('/entrar');
  const sessao = await obterSessao();
  if (!sessao) redirect('/concluir-cadastro');
  if (sessao.situacao === 'liberada') redirect('/');
  const recusada = sessao.situacao === 'recusada';
  const suporte = linkSuporte(process.env.SUPORTE_WHATSAPP, { loja: sessao.empresaNome, usuario: sessao.usuarioNome });
  return (
    <main className="cartao-entrada">
      <div className="marca-acesso"><LogoGivtec /></div>
      {recusada ? (
        <>
          <h1>Cadastro não aprovado</h1>
          <p className="discreto">
            A loja {sessao.empresaNome} não foi liberada para usar o Givtec. Se você acha que foi engano, fale com
            a gente: podemos rever o cadastro.
          </p>
          {suporte ? (
            <a href={suporte} target="_blank" rel="noopener noreferrer" className="botao-principal botao-link">Falar com o suporte</a>
          ) : null}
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
