import type { Metadata } from 'next';
import Link from 'next/link';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { lerMapa } from '@/lib/importacao/dados.ts';
import { ImportarProdutos } from './ImportarProdutos.tsx';

export const metadata: Metadata = { title: 'Importar acessórios e peças · GestorCell' };

export default async function Importar() {
  const s = await exigirPermissaoTela('estoque.entrada');
  const mapa = await comEmpresa(contexto(s), (tx) => lerMapa(tx, 'produtos'));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/estoque/produtos" className="voltar">‹ Acessórios e peças</Link>
        <h1>Importar acessórios e peças</h1>
        <p className="discreto">Da planilha do sistema antigo ou do fornecedor. Produto novo é cadastrado; o que já existe (mesmo código de barras ou, sem código, mesmo nome) recebe a quantidade como entrada.</p>
      </header>
      <ImportarProdutos colunasSalvas={(mapa?.colunas ?? null) as Record<string, string> | null} />
    </div>
  );
}
