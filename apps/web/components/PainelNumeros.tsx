'use client';

import Link from 'next/link';
import { useContext, useState } from 'react';
import { ContextoOcultar, lembrarOcultar } from './OcultarValores.tsx';

export interface NumerosHoje { total: string | null; vendas: string | null; lucro: string | null; caixa: string | null }
export interface NumerosMes {
  titulo: string; variacao: string | null; queda: boolean; rotuloGrafico: string; alturas: number[]; faturamento: string;
  /** null: a pessoa não vê custo e lucro. */
  margem: string | null;
  /** Link para o painel da loja (Início, para quem vê Relatórios). */
  painel?: string | undefined;
}

/**
 * "Vendas de hoje" e o mês até agora, com Ocultar valores (protótipo: Início).
 * Dentro de um ProvedorOcultar (painel da loja), segue o botão da tela.
 */
export function PainelNumeros({ hoje, mes, ocultoInicial }: { hoje: NumerosHoje | null; mes: NumerosMes | null; ocultoInicial: boolean }) {
  const tela = useContext(ContextoOcultar);
  const [local, setLocal] = useState(ocultoInicial);
  const oculto = tela ? tela.oculto : local;
  function alternar() {
    setLocal(!local);
    lembrarOcultar(!local);
  }
  const temValor = !tela && hoje !== null && (hoje.total !== null || hoje.lucro !== null || hoje.caixa !== null);
  return (
    <>
      {hoje ? (
        <section className="vendas-hoje" aria-labelledby="t-hoje">
          <div className="vendas-hoje-topo">
            <h2 id="t-hoje">Vendas de hoje</h2>
            {temValor ? <button type="button" aria-pressed={oculto} onClick={alternar}>{oculto ? 'Mostrar valores' : 'Ocultar valores'}</button> : null}
          </div>
          {hoje.total !== null ? <span className="vendas-hoje-total">{oculto ? 'R$ •••••' : hoje.total}</span> : null}
          <dl className="vendas-hoje-dados">
            {hoje.vendas !== null ? <div><dt>Vendas</dt><dd>{hoje.vendas}</dd></div> : null}
            {hoje.lucro !== null ? <div><dt>Lucro</dt><dd className="lucro">{oculto ? '•••••' : hoje.lucro}</dd></div> : null}
            {hoje.caixa !== null ? <div><dt>No caixa</dt><dd>{oculto ? '•••••' : hoje.caixa}</dd></div> : null}
          </dl>
        </section>
      ) : null}
      {mes ? (
        <section className="mes-ate-agora" aria-labelledby="t-mes">
          <div className="mes-topo">
            <h2 id="t-mes">{mes.titulo}</h2>
            {mes.variacao ? <span className={mes.queda ? 'variacao queda' : 'variacao'}>{mes.variacao}</span> : null}
          </div>
          <div className="grafico-mes" role="img" aria-label={mes.rotuloGrafico}>
            {mes.alturas.map((h, i) => <div key={i} className={i === mes.alturas.length - 1 ? 'barra hoje' : 'barra'} style={{ height: h }} />)}
          </div>
          <dl className="mes-dados">
            <div><dt>Faturamento</dt><dd>{oculto ? 'R$ •••••' : mes.faturamento}</dd></div>
            {mes.margem !== null ? <div><dt>Margem média</dt><dd>{oculto ? '•••' : mes.margem}</dd></div> : null}
          </dl>
          {mes.painel ? <Link href={mes.painel} className="link-painel">Ver painel da loja</Link> : null}
        </section>
      ) : null}
    </>
  );
}
