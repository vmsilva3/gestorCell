import { formatarCnpj, formatarCpf, formatarReais, formatarWhatsapp, ROTULO_FORMA_VENDA, TERMO_GARANTIA_PADRAO, termoDaTroca } from '@gestorcell/core';
import type { ReciboPublico } from '@/lib/db/index.ts';

/** Recibo e termo de garantia. O mesmo para imprimir (A4 ou bobina de 80 mm) e para o link do cliente. */
export function Recibo({ r, formato }: { r: ReciboPublico; formato: 'a4' | '80mm' }) {
  const numero = `VD ${String(r.numero).padStart(6, '0')}`;
  const comGarantia = r.itens.some((i) => i.garantia);
  const termo = (r.loja.termo?.trim() || TERMO_GARANTIA_PADRAO).split(/\n{2,}/);
  return (
    <article className={formato === '80mm' ? 'recibo recibo-80mm' : 'recibo recibo-a4'} aria-label={`Recibo da venda ${numero}`}>
      <header className="recibo-topo">
        <strong className="recibo-loja">{r.loja.nome}</strong>
        {r.loja.cnpj ? <span>CNPJ {formatarCnpj(r.loja.cnpj)}</span> : null}
        {r.loja.endereco ? <span>{r.loja.endereco}</span> : null}
        {r.loja.whatsapp ? <span>WhatsApp {formatarWhatsapp(r.loja.whatsapp)}</span> : null}
      </header>
      <h1 className="recibo-titulo">Recibo de venda {numero}</h1>
      {r.status === 'cancelada' ? <p className="recibo-cancelada">VENDA CANCELADA</p> : null}
      <p className="recibo-meta">{r.quando}{r.vendedor ? ` · Vendedor: ${r.vendedor}` : ''}</p>
      <p className="recibo-meta">Cliente: {r.cliente ?? 'Consumidor'}</p>

      <table className="recibo-itens">
        <thead><tr><th scope="col">Item</th><th scope="col" className="direita">Valor</th></tr></thead>
        <tbody>
          {r.itens.map((i, n) => (
            <tr key={n}>
              <td>
                {i.quantidade > 1 ? `${i.quantidade} × ` : ''}{i.descricao}
                {i.desconto ? <span className="recibo-sub"> (desconto {formatarReais(i.desconto)})</span> : null}
                {i.garantia ? <span className="recibo-sub recibo-garantia">Garantia da loja até {i.garantia}</span> : null}
              </td>
              <td className="direita numero">{formatarReais(i.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="recibo-totais">
        {r.desconto ? <><dt>Subtotal</dt><dd>{formatarReais(r.subtotal)}</dd><dt>Desconto</dt><dd>−{formatarReais(r.desconto)}</dd></> : null}
        <dt className="forte">Total</dt><dd className="forte">{formatarReais(r.total)}</dd>
        {r.pagamentos.map((p, n) => (
          <span key={n} className="recibo-pag"><dt>{ROTULO_FORMA_VENDA[p.forma]}{p.parcelas > 1 ? ` ${p.parcelas}x` : ''}</dt><dd>{formatarReais(p.valor)}</dd></span>
        ))}
      </dl>

      {r.trocas.length > 0 ? (
        <section className="recibo-termo" aria-labelledby="t-troca">
          <h2 id="t-troca">Aparelho recebido na troca</h2>
          {r.trocas.map((t, n) => (
            <div key={n} className="recibo-troca">
              <p className="forte">{t.descricao} · {t.identificacao} · {formatarReais(t.valor)}</p>
              {termoDaTroca({
                loja: r.loja.nome, cliente: r.cliente ?? 'o cliente', documento: r.cliente_documento ? formatarCpf(r.cliente_documento) : null,
                aparelho: t.descricao, identificacao: t.identificacao, valor: t.valor,
              }).map((p, k) => <p key={k}>{p}</p>)}
            </div>
          ))}
        </section>
      ) : null}
      {comGarantia ? (
        <section className="recibo-termo" aria-labelledby="t-termo">
          <h2 id="t-termo">Termo de garantia</h2>
          {termo.map((p, n) => <p key={n}>{p}</p>)}
        </section>
      ) : null}
      <div className="recibo-assinatura">
        <span>Assinatura do cliente</span>
      </div>
    </article>
  );
}
