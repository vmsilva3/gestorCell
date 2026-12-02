import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { pode } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { cancelarInventarioAcao } from '@/lib/inventario/acoes.ts';
import { resumoInventario } from '@/lib/inventario/dados.ts';
import { Resumo } from '../Resumo.tsx';
import { Concluir } from './Concluir.tsx';

export const metadata: Metadata = { title: 'Resultado do inventário · GestorCell' };

export default async function ResultadoInventario({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ baixar?: string }> }) {
  const s = await exigirPermissaoTela('estoque.inventario');
  const { id } = await params;
  const { baixar } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const dados = await comEmpresa(contexto(s), async (tx) => {
    const [inv] = await tx<{ status: string }[]>`select status from inventario where id = ${id}`;
    if (!inv) return null;
    return { status: inv.status, resumo: inv.status === 'aberto' ? await resumoInventario(tx, id) : null };
  });
  if (!dados) notFound();
  if (!dados.resumo) redirect(`/estoque/inventario/${id}`);
  const r = dados.resumo;
  const podeBaixa = pode(s.permissoes, 'estoque.baixa');
  return (
    <div className="pagina pagina-inventario">
      <header className="cabecalho-pagina">
        <Link href={`/estoque/inventario/${id}`} className="voltar">‹ Voltar a bipar</Link>
        <h1>Resultado do inventário</h1>
        <p className="discreto">Ainda dá para voltar e bipar mais. Concluir guarda o resultado e aplica o que você marcar.</p>
      </header>
      <Resumo r={r} podeBaixa={podeBaixa} />
      <section className="painel" aria-labelledby="t-concluir">
        <h2 id="t-concluir">Concluir</h2>
        <Concluir id={id} faltando={r.aparelhosFaltando.length} naoContados={r.produtosNaoContados.length} podeBaixa={podeBaixa} baixarMarcado={baixar === '1'} />
        <form action={cancelarInventarioAcao} className="linha-acao">
          <input type="hidden" name="id" value={id} />
          <button type="submit" className="botao-neutro botao-pequeno">Cancelar inventário sem mexer no estoque</button>
        </form>
      </section>
    </div>
  );
}
