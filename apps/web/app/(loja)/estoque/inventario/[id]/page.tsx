import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { desfazerLeituraAcao } from '@/lib/inventario/acoes.ts';
import { leiturasRecentes, resumoInventario } from '@/lib/inventario/dados.ts';
import type { ResumoInventario } from '@/lib/inventario/regras.ts';
import { Bipar } from './Bipar.tsx';
import { Resumo } from './Resumo.tsx';

export const metadata: Metadata = { title: 'Inventário · GestorCell' };

export default async function InventarioAtual({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissaoTela('estoque.inventario');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const dados = await comEmpresa(contexto(s), async (tx) => {
    const [inv] = await tx<{ status: string; resumo: (ResumoInventario & { opcoes?: Record<string, boolean> }) | null; quando: string | null }[]>`
      select status, resumo, to_char(concluido_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando from inventario where id = ${id}`;
    if (!inv) return null;
    if (inv.status !== 'aberto') return { ...inv, leituras: null, progresso: null };
    const [leituras, progresso] = [await leiturasRecentes(tx, id), await resumoInventario(tx, id)];
    return { ...inv, leituras, progresso };
  });
  if (!dados) notFound();

  if (dados.status !== 'aberto') {
    return (
      <div className="pagina">
        <header className="cabecalho-pagina">
          <Link href="/estoque/inventario" className="voltar">‹ Inventário</Link>
          <h1>Inventário {dados.status === 'cancelado' ? 'cancelado' : 'concluído'}</h1>
          <p className="discreto">{dados.quando}</p>
        </header>
        {dados.resumo ? <Resumo r={dados.resumo} /> : <p className="estado-vazio">Cancelado sem mexer no estoque.</p>}
      </div>
    );
  }

  const p = dados.progresso;
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <Link href="/estoque/inventario" className="voltar">‹ Inventário</Link>
          <h1>Inventário em andamento</h1>
          <p className="discreto numero">Aparelhos conferidos: {p?.aparelhosConferidos ?? 0} de {p?.aparelhosEsperados ?? 0} · {dados.leituras?.total ?? 0} leituras</p>
        </div>
        <Link href={`/estoque/inventario/${id}/resultado`} className="botao-neutro botao-pequeno">Ver resultado e concluir</Link>
      </header>
      <section className="painel" aria-label="Bipar"><Bipar id={id} /></section>
      <section className="painel" aria-labelledby="t-recentes">
        <h2 id="t-recentes">Últimas leituras</h2>
        {(dados.leituras?.recentes.length ?? 0) === 0 ? <p className="estado-vazio">Nada bipado ainda.</p> : (
          <ul className="lista-escolha">
            {dados.leituras?.recentes.map((l) => (
              <li key={l.id} className="linha-leitura">
                <span className="numero discreto">{l.quando}</span>
                <span className="forte">{l.descricao}{l.quantidade > 1 ? ` × ${l.quantidade}` : ''}</span>
                <span className="numero discreto">{l.codigo}</span>
                <form action={desfazerLeituraAcao}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="leitura" value={l.id} />
                  <button type="submit" className="link-botao" aria-label={`Desfazer leitura de ${l.descricao} (${l.codigo})`}>Desfazer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
