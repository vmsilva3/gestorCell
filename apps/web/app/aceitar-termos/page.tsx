import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FormSair } from '@/components/FormSair.tsx';
import { LogoGivtec } from '@/components/LogoGivtec.tsx';
import { contexto, exigirSessao } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { documentosAceitos } from '@/lib/termos/dados.ts';
import { aceitaPelaLoja, faltaAceite, versaoPorExtenso } from '@/lib/termos/regras.ts';
import { FormularioAceitar } from './FormularioAceitar.tsx';

export const metadata: Metadata = { title: 'Termos de uso · Givtec' };

// Tela nova (não existe no protótipo): segue o visual das telas de entrada.
// Aparece para quem cuida da conta da loja enquanto ela não aceitou a versão
// em vigor; o resto da equipe nunca chega aqui.
export default async function AceitarTermos() {
  const sessao = await exigirSessao();
  if (!aceitaPelaLoja(sessao.permissoes)) redirect('/');
  if (!faltaAceite(await comEmpresa(contexto(sessao), (tx) => documentosAceitos(tx)))) redirect('/');
  return (
    <main className="cartao-entrada">
      <div className="marca-acesso"><LogoGivtec /></div>
      <h1>Aceite os termos para continuar</h1>
      <p className="discreto">
        Publicamos os Termos de uso e a Política de privacidade do Givtec (versão de {versaoPorExtenso()}).
        Como responsável pela conta da loja {sessao.empresaNome}, leia e aceite para continuar.
        O resto da equipe continua usando normalmente.
      </p>
      <FormularioAceitar />
      <div className="separador" />
      <FormSair>
        <button type="submit" className="botao-neutro">Sair</button>
      </FormSair>
    </main>
  );
}
