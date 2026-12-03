import Link from 'next/link';
import type { ResumoInventario } from '@/lib/inventario/regras.ts';
import { legendaDivergencias, linhasContagem, precisaAtencao, totalDivergencias, tudoConfere } from '@/lib/inventario/regras.ts';
import { ListaAtencao, TabelaContagem } from './Contagem.tsx';

/** Resultado do inventário (em andamento ou já concluído). */
export function Resumo({ r, podeBaixa = false }: { r: ResumoInventario; podeBaixa?: boolean }) {
  const linhas = linhasContagem(r);
  const atencao = linhas.filter(precisaAtencao);
  const foraDaLoja = r.aparelhosForaDaLoja ?? [];
  return (
    <>
      {tudoConfere(r) ? <p className="aviso-ok" role="status">Tudo confere: nada faltando nem sobrando.</p> : null}
      <section className="cartoes-resumo cartoes-inventario" aria-label="Números do inventário">
        <div className="cartao-numero"><span className="discreto">No sistema</span><strong className="numero">{r.aparelhosEsperados}</strong><span className="legenda-cartao">aparelhos na loja</span></div>
        <div className="cartao-numero"><span className="discreto">Bipados</span><strong className="numero">{r.aparelhosConferidos}</strong><span className="legenda-cartao">de {r.aparelhosEsperados}</span></div>
        <div className="cartao-numero"><span className="discreto">Faltando</span><strong className={r.aparelhosFaltando.length > 0 ? 'numero texto-alerta' : 'numero'}>{r.aparelhosFaltando.length}</strong><span className="legenda-cartao">precisa de baixa ou busca</span></div>
        <div className="cartao-numero"><span className="discreto">Divergências</span><strong className="numero">{totalDivergencias(r)}</strong><span className="legenda-cartao">{legendaDivergencias(r)}</span></div>
      </section>
      {atencao.length > 0 ? (
        <section className="painel" aria-labelledby="t-atencao-resultado">
          <h2 id="t-atencao-resultado">Precisa de atenção</h2>
          <p className="discreto">Faltando: está no sistema e não foi bipado. Divergência: foi bipado, mas o sistema não espera ele na loja.</p>
          <ListaAtencao linhas={atencao} podeBaixa={podeBaixa} limite={Number.POSITIVE_INFINITY} />
        </section>
      ) : null}
      {foraDaLoja.length > 0 ? (
        <section className="painel" aria-labelledby="t-fora-loja">
          <h2 id="t-fora-loja">Fora da loja</h2>
          <p className="discreto">Em conserto e não bipados. Não contam como faltando.</p>
          <ul className="lista-escolha">
            {foraDaLoja.map((a) => <li key={a.id} className="linha-leitura"><Link href={`/estoque/${a.id}`} className="forte">{a.nome}</Link><span className="numero discreto">{a.codigo ?? 'IMEI pendente'}</span></li>)}
          </ul>
        </section>
      ) : null}
      {linhas.length > 0 ? (
        <details className="painel detalhes-contagem">
          <summary>Todos os aparelhos da contagem ({linhas.length})</summary>
          <TabelaContagem linhas={linhas} />
        </details>
      ) : null}
      {r.produtos.length + r.produtosNaoContados.length > 0 ? (
        <section className="painel" aria-labelledby="t-acessorios">
          <h2 id="t-acessorios">Produtos (acessórios, peças e outros)</h2>
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">Produto</th><th scope="col" className="direita">No sistema</th><th scope="col" className="direita">Contado</th><th scope="col" className="direita">Diferença</th></tr></thead>
              <tbody>
                {r.produtos.map((p) => (
                  <tr key={p.id}>
                    <td data-rotulo="Produto" className="forte">{p.nome}</td>
                    <td data-rotulo="No sistema" className="direita numero">{p.saldo}</td>
                    <td data-rotulo="Contado" className="direita numero">{p.contado}</td>
                    <td data-rotulo="Diferença" className={p.diferenca === 0 ? 'direita numero' : 'direita numero forte texto-alerta'}>{p.diferenca > 0 ? `+${p.diferenca}` : p.diferenca}</td>
                  </tr>
                ))}
                {r.produtosNaoContados.map((p) => (
                  <tr key={p.id}>
                    <td data-rotulo="Produto" className="forte">{p.nome}</td>
                    <td data-rotulo="No sistema" className="direita numero">{p.saldo}</td>
                    <td data-rotulo="Contado" className="direita discreto">não bipado</td>
                    <td data-rotulo="Diferença" className="direita discreto">—</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
