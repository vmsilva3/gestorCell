import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { caixaAbertoId, lerCaixa } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { Fechar } from './Fechar.tsx';

export const metadata: Metadata = { title: 'Fechar caixa · GestorCell' };

export default async function FecharCaixa() {
  const s = await exigirPermissaoTela('venda.criar');
  const caixa = await comEmpresa(contexto(s), async (tx) => {
    const id = await caixaAbertoId(tx);
    return id ? lerCaixa(tx, id) : null;
  });
  if (!caixa) redirect('/caixa');
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/caixa" className="voltar">‹ Caixa</Link>
        <h1>Fechar caixa</h1>
        <p className="discreto">Conte o dinheiro da gaveta e confira as outras formas. A diferença aparece na hora.</p>
      </header>
      <section className="painel" aria-label="Conferência">
        <Fechar id={caixa.id} esperado={caixa.esperado} />
      </section>
    </div>
  );
}
