import type { Metadata } from 'next';
import Link from 'next/link';
import { MAX_MUDAR_PRECOS, pode } from '@gestorcell/core';
import { SemResultado } from '@/components/SemResultado.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { aparelhosParaMudarPreco } from '@/lib/estoque/consulta.ts';
import { enderecoEstoque, etiquetasDosFiltros, lerFiltros } from '@/lib/estoque/filtros.ts';
import { MudarPrecos } from './MudarPrecos.tsx';

export const metadata: Metadata = { title: 'Mudar preços · Givtec' };

export default async function PaginaMudarPrecos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await exigirPermissaoTela('estoque.editar');
  const filtros = lerFiltros(await searchParams);
  const { aparelhos, total } = await comEmpresa(contexto(s), (tx) => aparelhosParaMudarPreco(tx, filtros, pode(s.permissoes, 'dados.custo_lucro')));
  const voltar = enderecoEstoque({ ...filtros, pagina: 1 });
  const filtrado = filtros.situacao !== 'estoque' || filtros.textoBusca !== '' || etiquetasDosFiltros(filtros).length > 0;
  return (
    <div className="pagina pagina-precos">
      <header className="cabecalho-pagina">
        <Link href={voltar} className="voltar">‹ Estoque</Link>
        <h1>Mudar preços</h1>
        <p className="discreto">{filtrado ? 'Os aparelhos da busca e dos filtros que você usou no Estoque.' : 'Para ver só alguns, use a busca e os filtros do Estoque antes.'}</p>
      </header>
      {total > aparelhos.length ? (
        <p className="aviso-atencao" role="status">São {total.toLocaleString('pt-BR')} aparelhos e aqui cabem {MAX_MUDAR_PRECOS} por vez. Use os filtros do Estoque para dividir.</p>
      ) : null}
      {aparelhos.length ? <MudarPrecos aparelhos={aparelhos} filtrado={filtrado} voltar={voltar} /> : (
        <section className="painel">
          <SemResultado titulo="Nenhum aparelho para mudar de preço" dica="Só entram aparelhos que ainda estão no estoque. Volte e escolha outros filtros.">
            <Link href="/estoque" className="botao-neutro botao-pequeno">Ver o estoque</Link>
          </SemResultado>
        </section>
      )}
    </div>
  );
}
