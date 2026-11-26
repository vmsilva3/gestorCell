import type { Metadata } from 'next';
import Link from 'next/link';
import { exigirSessao } from '@/lib/auth/sessao.ts';

export const metadata: Metadata = { title: 'Sem acesso · GestorCell' };

export default async function SemAcesso() {
  const s = await exigirSessao();
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <h1>Sem acesso a esta tela</h1>
        <p>O perfil {s.perfilNome} não tem permissão para abrir esta tela. Se precisar, peça ao dono da loja para liberar.</p>
      </header>
      <p><Link href="/" className="botao-neutro botao-pequeno">Ir para o Início</Link></p>
    </div>
  );
}
