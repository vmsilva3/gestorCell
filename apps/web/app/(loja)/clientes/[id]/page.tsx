import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatarReais, hojeNoFuso, pode, podeVerValoresDoCliente, ROTULO_STATUS_OS, type StatusOs } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { lerCliente } from '@/lib/clientes/dados.ts';
import { soCadastro } from '@/lib/clientes/regras.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { FormCliente } from '../FormCliente.tsx';

export const metadata: Metadata = { title: 'Cliente · Givtec' };

export default async function FichaCliente({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  const s = await exigirPermissaoTela('clientes.ver');
  const [{ id }, { novo }] = await Promise.all([params, searchParams]);
  const [c, origens] = await comEmpresa(contexto(s), async (tx) => [await lerCliente(tx, id, hojeNoFuso()), await opcoesAtivas(tx, 'origem_cliente')] as const);
  if (!c) notFound();
  const podeEditar = pode(s.permissoes, 'clientes.editar');
  // gasto e crediário: só quem vê financeiro ou faturamento (o técnico e o vendedor, por padrão, não)
  const verValores = podeVerValoresDoCliente(s.permissoes);
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/clientes" className="voltar">‹ Clientes</Link>
        <h1>{c.nome}</h1>
        <p className="discreto">
          Cliente desde {c.criadoEm}{c.origem ? ` · veio por ${c.origem}` : ''}
          {c.indicadoPor ? <> · indicado por <Link href={`/clientes/${c.indicadoPor.id}`}>{c.indicadoPor.nome}</Link></> : null}
          {c.indicou ? ` · indicou ${c.indicou} ${c.indicou === 1 ? 'cliente' : 'clientes'}` : ''}
        </p>
      </header>
      {novo ? <p className="aviso-ok" role="status">Cliente cadastrado.</p> : null}
      <div className="cartoes-resumo">
        {verValores ? <div className="cartao-numero"><span className="discreto">Total gasto</span><strong className="numero">{formatarReais(c.totalGasto)}</strong></div> : null}
        <div className="cartao-numero"><span className="discreto">Compras</span><strong className="numero">{c.compras.filter((v) => v.status === 'concluida').length}</strong></div>
        <div className="cartao-numero"><span className="discreto">Ordens de serviço</span><strong className="numero">{c.os.length}</strong></div>
        {verValores ? <div className="cartao-numero"><span className="discreto">Crediário</span><strong className={c.devendo ? 'numero texto-alerta' : 'numero'}>{c.devendo ? `deve ${formatarReais(c.devendo)}` : c.limite !== null ? `limite ${formatarReais(c.limite)}` : 'sem limite'}</strong></div> : null}
      </div>
      <div className="colunas">
        <section className="painel painel-largo" aria-labelledby="t-garantias">
          <h2 id="t-garantias">Garantias ativas</h2>
          {c.garantiasAtivas.length === 0 ? <p className="estado-vazio">Nenhuma garantia ativa.</p> : (
            <ul className="lista-escolha">{c.garantiasAtivas.map((g, n) => <li key={n} className="linha-historico"><span>{g.descricao}</span><span className="discreto">até {g.ate}</span></li>)}</ul>
          )}
          <h2 className="subtitulo">Compras</h2>
          {c.compras.length === 0 ? <p className="estado-vazio">Nenhuma compra.</p> : (
            <ul className="lista-escolha">
              {c.compras.map((v) => (
                <li key={v.id} className="linha-historico">
                  <Link href={`/vendas/${v.id}`}>VD {String(v.numero).padStart(6, '0')}</Link>
                  <span className="discreto">{v.quando}</span>
                  {v.status === 'cancelada' ? <span className="discreto">cancelada</span> : verValores ? <span className="numero">{formatarReais(v.total)}</span> : null}
                </li>
              ))}
            </ul>
          )}
          {c.aparelhos.length ? (
            <>
              <h2 className="subtitulo">Aparelhos comprados</h2>
              <ul className="lista-escolha">{c.aparelhos.map((a, n) => <li key={n} className="linha-historico"><span>{a.descricao}</span><span className="discreto">{a.quando}{a.garantiaFim ? ` · garantia até ${a.garantiaFim}` : ''}</span></li>)}</ul>
            </>
          ) : null}
          <h2 className="subtitulo">Ordens de serviço</h2>
          {c.os.length === 0 ? <p className="estado-vazio">Nenhuma OS.</p> : (
            <ul className="lista-escolha">
              {c.os.map((o) => (
                <li key={o.id} className="linha-historico">
                  <Link href={`/assistencia/${o.id}`}>OS {String(o.numero).padStart(6, '0')}</Link>
                  <span>{o.aparelho}</span>
                  <span className="discreto">{ROTULO_STATUS_OS[o.status as StatusOs]} · {o.quando}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="painel coluna-acoes" aria-labelledby="t-dados-cliente">
          <h2 id="t-dados-cliente">Dados do cliente</h2>
          {podeEditar ? <FormCliente id={c.id} dados={soCadastro(c)} origens={origens} indicadoPor={c.indicadoPor?.nome ?? null} /> : (
            <dl className="lista-dados">
              <dt>WhatsApp</dt><dd>{c.whatsapp ?? '—'}</dd>
              <dt>E-mail</dt><dd>{c.email ?? '—'}</dd>
              <dt>Endereço</dt><dd>{c.endereco ?? '—'}</dd>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
