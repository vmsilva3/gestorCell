import { formatarReais } from '@gestorcell/core';
import type { OrcamentoPublico } from '@/lib/db/index.ts';

/** Itens e total do orçamento enviado (link do cliente e comprovante). */
export function TabelaOrcamento({ orcamento }: { orcamento: OrcamentoPublico }) {
  return (
    <>
      <table className="recibo-itens">
        <thead><tr><th scope="col">Serviço ou peça</th><th scope="col" className="direita">Qtd.</th><th scope="col" className="direita">Valor</th></tr></thead>
        <tbody>
          {orcamento.itens.map((i, n) => (
            <tr key={n}>
              <td>{i.descricao}{i.quantidade > 1 ? <span className="recibo-sub">{i.quantidade} × {formatarReais(i.preco_unitario)}</span> : null}</td>
              <td className="direita">{i.quantidade}</td>
              <td className="direita">{formatarReais(i.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="recibo-totais"><dt><strong>Total</strong></dt><dd><strong>{formatarReais(orcamento.total ?? 0)}</strong></dd></dl>
    </>
  );
}
