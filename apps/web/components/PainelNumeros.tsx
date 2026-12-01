'use client';

import { useState } from 'react';

/** Lembra a escolha neste aparelho; o servidor (Início) lê e já desenha oculto (sem piscar o valor). */
const COOKIE_OCULTAR = 'ocultar_valores';

export interface NumerosHoje { total: string | null; vendas: string | null; lucro: string | null; caixa: string | null }
export interface NumerosMes {
  titulo: string; variacao: string | null; queda: boolean; rotuloGrafico: string; alturas: number[]; faturamento: string;
  /** null: a pessoa não vê custo e lucro. */
  margem: string | null;
}

/** "Vendas de hoje" e o mês até agora, com Ocultar valores (protótipo: Início). */
export function PainelNumeros({ hoje, mes, ocultoInicial }: { hoje: NumerosHoje | null; mes: NumerosMes | null; ocultoInicial: boolean }) {
  const [oculto, setOculto] = useState(ocultoInicial);
  function alternar() {
    const novo = !oculto;
    setOculto(novo);
    document.cookie = `${COOKIE_OCULTAR}=${novo ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  }
  const temValor = hoje !== null && (hoje.total !== null || hoje.lucro !== null || hoje.caixa !== null);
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
        </section>
      ) : null}
    </>
  );
}
