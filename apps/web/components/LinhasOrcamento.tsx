import { formatarReais, type ResumoOrcamentoVenda } from '@gestorcell/core';

/** Itens, desconto, troca e total: o mesmo na lista da loja e no link do cliente. */
export function LinhasOrcamento({ resumo: r, rotuloTroca = 'Troca' }: { resumo: ResumoOrcamentoVenda; rotuloTroca?: string }) {
  return (
    <dl className="linhas-resumo numero">
      {r.itens.map((i, n) => <div key={n}><dt>{i.quantidade > 1 ? `${i.quantidade} × ` : ''}{i.descricao}</dt><dd>{formatarReais(i.total)}</dd></div>)}
      {r.desconto > 0 ? <div><dt>Desconto</dt><dd>−{formatarReais(r.desconto)}</dd></div> : null}
      {r.trocas.map((t, n) => <div key={`t${n}`}><dt>{rotuloTroca}: {t.descricao}</dt><dd>−{formatarReais(t.valor)}</dd></div>)}
      <div className="total"><dt>Total</dt><dd>{formatarReais(r.total)}</dd></div>
    </dl>
  );
}
