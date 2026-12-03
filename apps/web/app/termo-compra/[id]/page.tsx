import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatarCnpj, formatarCpf, formatarReais, formatarWhatsapp, pode, termoDaCompra } from '@gestorcell/core';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { lerCompraCliente } from '@/lib/entrada/compra.ts';
import { DesfazerCompra } from './DesfazerCompra.tsx';

export const metadata: Metadata = { title: 'Termo de compra · GestorCell' };

/** Termo da compra de aparelho usado de um cliente, para imprimir e assinar. */
export default async function TermoCompra({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ etiquetas?: string }> }) {
  const s = await exigirPermissaoTela('estoque.entrada');
  const [{ id }, { etiquetas }] = await Promise.all([params, searchParams]);
  const c = await comEmpresa(contexto(s), (tx) => lerCompraCliente(tx, id));
  if (!c) notFound();
  const numero = `EN ${String(c.numero).padStart(6, '0')}`;
  const cpf = c.documento ? formatarCpf(c.documento) : '____________________';
  return (
    <div className="impressao impressao-recibo-a4">
      <style>{'@page { size: A4; margin: 15mm; }'}</style>
      <header className="barra-impressao">
        <Link href={`/estoque?entrada=${c.numero}`} className="voltar">‹ Estoque</Link>
        {!c.desfeita ? (
          <Link href={`/etiquetas?entrada=${c.numero}`} className={etiquetas ? 'botao-principal botao-pequeno' : 'botao-neutro botao-pequeno'}>Imprimir etiquetas</Link>
        ) : null}
        <BotaoImprimir />
      </header>
      {c.desfeita ? (
        <p className="aviso-erro barra-impressao" role="status">Compra desfeita em {c.desfeita.quando}: {c.desfeita.motivo}. O dinheiro voltou ao caixa e os aparelhos saíram do estoque.</p>
      ) : null}
      <article className="recibo recibo-a4" aria-label={`Termo de compra ${numero}`}>
        <header className="recibo-topo">
          <strong className="recibo-loja">{c.loja.nome}</strong>
          {c.loja.cnpj ? <span>CNPJ {formatarCnpj(c.loja.cnpj)}</span> : null}
          {c.loja.endereco ? <span>{c.loja.endereco}</span> : null}
          {c.loja.whatsapp ? <span>WhatsApp {formatarWhatsapp(c.loja.whatsapp)}</span> : null}
        </header>
        <h1 className="recibo-titulo">Termo de compra de aparelho usado · {numero}</h1>
        <p className="recibo-meta">{c.quando} · Cliente: {c.cliente} · CPF {cpf}</p>
        <table className="recibo-itens">
          <thead><tr><th scope="col">Aparelho</th><th scope="col">Identificação</th></tr></thead>
          <tbody>
            {c.aparelhos.map((a, n) => <tr key={n}><td>{a.aparelho}</td><td>{a.identificacao}</td></tr>)}
          </tbody>
          <tfoot><tr><th scope="row">Total pago ({c.forma === 'pix' ? 'Pix' : 'dinheiro'})</th><td className="direita">{formatarReais(c.total)}</td></tr></tfoot>
        </table>
        <section className="recibo-termo" aria-label="Declaração do cliente">
          {termoDaCompra({ loja: c.loja.nome, cliente: c.cliente, documento: cpf, aparelhos: c.aparelhos, valor: c.total, forma: c.forma })
            .map((p, k) => <p key={k}>{p}</p>)}
        </section>
        <div className="recibo-assinatura"><span>Assinatura do cliente</span></div>
      </article>
      {!c.desfeita && pode(s.permissoes, 'estoque.baixa') ? <DesfazerCompra id={c.id} naoDesfaz={c.naoDesfaz} /> : null}
    </div>
  );
}
