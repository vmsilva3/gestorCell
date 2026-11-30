import Link from 'next/link';
import type { ResumoInventario } from '@/lib/inventario/regras.ts';
import { tudoConfere } from '@/lib/inventario/regras.ts';

/** Resultado do inventário (em andamento ou já concluído). */
export function Resumo({ r }: { r: ResumoInventario }) {
  return (
    <>
      {tudoConfere(r) ? <p className="aviso-ok" role="status">Tudo confere: nada faltando nem sobrando.</p> : null}
      <section className="cartoes-resumo" aria-label="Números do inventário">
        <div className="cartao-numero"><span className="discreto">Aparelhos conferidos</span><strong className="numero">{r.aparelhosConferidos} de {r.aparelhosEsperados}</strong></div>
        <div className="cartao-numero"><span className="discreto">Aparelhos faltando</span><strong className="numero">{r.aparelhosFaltando.length}</strong></div>
        <div className="cartao-numero"><span className="discreto">Fora do estoque ou não encontrados</span><strong className="numero">{r.aparelhosForaDoEstoque.length + r.naoEncontrados.length}</strong></div>
        <div className="cartao-numero"><span className="discreto">Acessórios com diferença</span><strong className="numero">{r.produtos.filter((p) => p.diferenca !== 0).length}</strong></div>
      </section>
      {r.aparelhosFaltando.length > 0 ? (
        <section className="painel" aria-labelledby="t-faltando">
          <h2 id="t-faltando">Aparelhos faltando</h2>
          <p className="discreto">Estão no sistema e não foram bipados.</p>
          <ul className="lista-escolha">
            {r.aparelhosFaltando.map((a) => <li key={a.id} className="linha-leitura"><Link href={`/estoque/${a.id}`} className="forte">{a.nome}</Link><span className="numero discreto">{a.codigo ?? 'IMEI pendente'}</span></li>)}
          </ul>
        </section>
      ) : null}
      {r.aparelhosForaDoEstoque.length + r.naoEncontrados.length > 0 ? (
        <section className="painel" aria-labelledby="t-sobrando">
          <h2 id="t-sobrando">Sobrando</h2>
          <ul className="lista-escolha">
            {r.aparelhosForaDoEstoque.map((a) => <li key={a.id} className="linha-leitura"><Link href={`/estoque/${a.id}`} className="forte">{a.nome}</Link><span className="discreto">está como {a.status}</span></li>)}
            {r.naoEncontrados.map((c) => <li key={c} className="linha-leitura"><span className="numero forte">{c}</span><span className="discreto">não encontrado no sistema</span></li>)}
          </ul>
        </section>
      ) : null}
      {r.produtos.length + r.produtosNaoContados.length > 0 ? (
        <section className="painel" aria-labelledby="t-acessorios">
          <h2 id="t-acessorios">Acessórios e peças</h2>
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
