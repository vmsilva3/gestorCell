import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatarReais, formatarWhatsapp, margemBps, pode, ROTULO_FORMA_VENDA } from '@gestorcell/core';
import { Sensivel, ValoresSensiveis } from '@/components/ValoresSensiveis.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { formatarPercentual } from '@/lib/formato.ts';
import { lerVenda } from '@/lib/vendas/dados.ts';
import { BotoesRecibo } from './BotoesRecibo.tsx';
import { CancelarVenda } from './Cancelar.tsx';

export const metadata: Metadata = { title: 'Venda · GestorCell' };

export default async function VendaDetalhe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nova?: string; cancelada?: string }> }) {
  const s = await exigirPermissaoTela('venda.ver');
  const [{ id }, { nova, cancelada }] = await Promise.all([params, searchParams]);
  const verCusto = pode(s.permissoes, 'dados.custo_lucro');
  const v = await comEmpresa(contexto(s), (tx) => lerVenda(tx, id, verCusto));
  if (!v) notFound();
  const numero = `VD ${String(v.numero).padStart(6, '0')}`;
  const lucro = v.custo !== null && v.taxas !== null ? v.total - v.taxas - v.custo : null;

  const conteudo = (
    <>
      <section className="painel" aria-labelledby="t-itens-venda">
        <h2 id="t-itens-venda">Itens</h2>
        <div className="tabela-rolavel">
          <table className="tabela">
            <thead><tr><th scope="col">Item</th><th scope="col" className="direita">Qtd.</th><th scope="col" className="direita">Preço</th><th scope="col" className="direita">Desconto</th><th scope="col" className="direita">Total</th><th scope="col">Garantia até</th></tr></thead>
            <tbody>
              {v.itens.map((i, n) => (
                <tr key={n}>
                  <td data-rotulo="Item" className="forte">{i.itemId ? <Link href={`/estoque/${i.itemId}`}>{i.descricao}</Link> : i.descricao}</td>
                  <td data-rotulo="Qtd." className="direita numero">{i.quantidade}</td>
                  <td data-rotulo="Preço" className="direita numero">{formatarReais(i.precoUnitario)}</td>
                  <td data-rotulo="Desconto" className="direita numero">{i.desconto ? `−${formatarReais(i.desconto)}` : '—'}</td>
                  <td data-rotulo="Total" className="direita numero">{formatarReais(i.total)}</td>
                  <td data-rotulo="Garantia até" className="numero">{i.garantiaFim ?? 'Sem garantia'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {v.trocas.length > 0 ? (
        <section className="painel" aria-labelledby="t-troca-venda">
          <h2 id="t-troca-venda">Aparelho na troca</h2>
          <ul className="lista-escolha">
            {v.trocas.map((t) => (
              <li key={t.itemId} className="linha-historico">
                <Link href={`/estoque/${t.itemId}`} className="forte">{t.descricao}</Link>
                <span className="numero discreto">{t.identificacao}</span>
                <span className="numero">{formatarReais(t.valor)}</span>
                <span className="discreto">{t.problemas.length ? `Com problema: ${t.problemas.join(', ')}` : 'Checklist sem problemas'}</span>
              </li>
            ))}
          </ul>
          <p className="ajuda">Entrou no estoque como Em revisão. Abra a ficha para tirar as fotos do estado do aparelho.</p>
        </section>
      ) : null}
      <div className="colunas">
        <section className="painel painel-largo" aria-labelledby="t-pag-venda">
          <h2 id="t-pag-venda">Pagamento</h2>
          <ul className="lista-escolha">
            {v.pagamentos.map((p, n) => (
              <li key={n} className="linha-historico">
                <span className="forte">{ROTULO_FORMA_VENDA[p.forma]}{p.parcelas > 1 ? ` ${p.parcelas}x` : ''}{p.maquininha ? ` · ${p.maquininha}` : ''}</span>
                <span className="numero">{formatarReais(p.valor)}</span>
                {p.forma === 'debito' || p.forma === 'credito' ? <span className="discreto">cai em {p.previsao}</span> : null}
              </li>
            ))}
          </ul>
        </section>
        <section className="painel coluna-acoes" aria-labelledby="t-tot-venda">
          <h2 id="t-tot-venda">Total</h2>
          <dl className="lista-dados">
            <dt>Subtotal</dt><dd className="numero">{formatarReais(v.subtotal)}</dd>
            {v.desconto ? <><dt>Desconto</dt><dd className="numero">−{formatarReais(v.desconto)}</dd></> : null}
            <dt>Total</dt><dd className="numero forte">{formatarReais(v.total)}</dd>
            {lucro !== null ? (
              <>
                <dt>Taxas</dt><dd className="numero"><Sensivel>{formatarReais(v.taxas ?? 0)}</Sensivel></dd>
                <dt>Lucro</dt><dd className="numero"><Sensivel>{formatarReais(lucro)} · {formatarPercentual(margemBps(v.total - (v.taxas ?? 0), v.custo ?? 0))}</Sensivel></dd>
              </>
            ) : null}
          </dl>
        </section>
      </div>
    </>
  );

  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <Link href="/vendas" className="voltar">‹ Vendas</Link>
          <h1>Venda {numero}</h1>
          <p className="discreto">
            {v.quando}{v.vendedor ? ` · ${v.vendedor}` : ''} · {v.cliente ? `${v.cliente.nome}${v.cliente.whatsapp ? ` · ${formatarWhatsapp(v.cliente.whatsapp)}` : ''}` : 'Consumidor'}
            {v.status === 'cancelada' ? ' · cancelada' : ''}
          </p>
        </div>
        {pode(s.permissoes, 'venda.criar') ? <Link href="/vender" className="botao-principal botao-pequeno">Nova venda</Link> : null}
      </header>
      {nova ? <p className="aviso-ok" role="status">Venda {numero} finalizada. O aparelho saiu do estoque e o pagamento entrou no caixa.</p> : null}
      {cancelada ? <p className="aviso-ok" role="status">Venda {numero} cancelada. Itens de volta ao estoque e estorno lançado no caixa.</p> : null}
      {v.cancelamento ? (
        <p className="aviso-erro" role="status">Cancelada em {v.cancelamento.quando}{v.cancelamento.quem ? ` por ${v.cancelamento.quem}` : ''}. Motivo: {v.cancelamento.motivo}</p>
      ) : null}
      <section className="painel" aria-labelledby="t-recibo">
        <h2 id="t-recibo">Recibo e garantia</h2>
        <BotoesRecibo vendaId={v.id} temWhatsapp={Boolean(v.cliente?.whatsapp)} />
      </section>
      {verCusto ? <ValoresSensiveis rotulo="lucro">{conteudo}</ValoresSensiveis> : conteudo}
      {v.status === 'concluida' && pode(s.permissoes, 'venda.cancelar') ? (
        <details className="painel">
          <summary>Cancelar esta venda</summary>
          <CancelarVenda id={v.id} temTroca={v.trocas.length > 0} />
        </details>
      ) : null}
    </div>
  );
}
