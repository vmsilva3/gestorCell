import type { Metadata } from 'next';
import Link from 'next/link';
import { ErroDominio, faixaParado, formatarReais, hojeNoFuso, lerPeriodo, pode, ROTULO_FORMA_VENDA, type FormaVenda, type Periodo } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { formatarPercentual } from '@/lib/formato.ts';
import { relatorioCrediario, relatorioEstoque, relatorioOs, relatorioVendas } from '@/lib/relatorios/dados.ts';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';

export const metadata: Metadata = { title: 'Relatórios · GestorCell' };

const TIPOS = [['vendas', 'Vendas'], ['estoque', 'Estoque'], ['os', 'Assistência'], ['crediario', 'Crediário']] as const;
type Tipo = (typeof TIPOS)[number][0];
const data = (iso: string) => iso.split('-').reverse().join('/');
const margem = (lucro: number, total: number) => (total ? formatarPercentual(Math.round((lucro * 10_000) / total)) : '—');

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ tipo?: string; de?: string; ate?: string }> }) {
  const s = await exigirPermissaoTela('relatorios.ver');
  const q = await searchParams;
  const tipo: Tipo = (TIPOS.map((t) => t[0]) as string[]).includes(q.tipo ?? '') ? (q.tipo as Tipo) : 'vendas';
  const hoje = hojeNoFuso();
  let periodo: Periodo; let erroPeriodo = '';
  try { periodo = lerPeriodo(q.de, q.ate, hoje); } catch (e) { if (!(e instanceof ErroDominio)) throw e; erroPeriodo = e.message; periodo = lerPeriodo(undefined, undefined, hoje); }
  const verLucro = pode(s.permissoes, 'dados.custo_lucro');
  const r = await comEmpresa(contexto(s), async (tx) => ({
    vendas: tipo === 'vendas' ? await relatorioVendas(tx, periodo) : null,
    estoque: tipo === 'estoque' ? await relatorioEstoque(tx, hoje) : null,
    os: tipo === 'os' ? await relatorioOs(tx, periodo) : null,
    crediario: tipo === 'crediario' ? await relatorioCrediario(tx, hoje) : null,
  }));
  const comPeriodo = tipo === 'vendas' || tipo === 'os';
  const csv = `/relatorios/csv?${new URLSearchParams({ tipo, de: periodo.de, ate: periodo.ate })}`;
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Relatórios</h1>
          <p className="discreto">{comPeriodo ? `De ${data(periodo.de)} a ${data(periodo.ate)}.` : 'Situação de hoje.'} Exporte para planilha ou imprima.</p>
        </div>
        <div className="acoes-cabecalho nao-imprimir">
          <a href={csv} className="botao-neutro botao-pequeno" download>Exportar planilha</a>
          <BotaoImprimir />
        </div>
      </header>
      <nav className="abas-estoque nao-imprimir" aria-label="Tipo de relatório">
        {TIPOS.map(([v, rot]) => <Link key={v} href={`/relatorios?${new URLSearchParams({ tipo: v, de: periodo.de, ate: periodo.ate })}`} className="aba" aria-current={tipo === v ? 'page' : undefined}>{rot}</Link>)}
      </nav>
      {comPeriodo ? (
        <form className="barra-filtros filtro-periodo nao-imprimir" action="/relatorios">
          <input type="hidden" name="tipo" value={tipo} />
          <div className="campo"><label htmlFor="rel-de">De</label><input id="rel-de" name="de" type="date" max={hoje} defaultValue={periodo.de} /></div>
          <div className="campo"><label htmlFor="rel-ate">Até</label><input id="rel-ate" name="ate" type="date" max={hoje} defaultValue={periodo.ate} /></div>
          <button type="submit" className="botao-neutro botao-pequeno">Ver período</button>
          {erroPeriodo ? <p className="erro" role="alert">{erroPeriodo}</p> : null}
        </form>
      ) : null}

      {r.vendas ? (
        <>
          <div className="cartoes-resumo">
            <div className="cartao-numero"><span className="discreto">Vendas</span><strong className="numero">{r.vendas.qtd}</strong></div>
            <div className="cartao-numero"><span className="discreto">Faturado</span><strong className="numero">{formatarReais(r.vendas.total)}</strong></div>
            <div className="cartao-numero"><span className="discreto">Ticket médio</span><strong className="numero">{formatarReais(r.vendas.qtd ? Math.round(r.vendas.total / r.vendas.qtd) : 0)}</strong></div>
            {verLucro ? <div className="cartao-numero"><span className="discreto">Lucro (após custo e taxas)</span><strong className="numero">{formatarReais(r.vendas.lucro)} · {margem(r.vendas.lucro, r.vendas.total)}</strong></div> : null}
          </div>
          <div className="colunas">
            <section className="painel" aria-labelledby="t-por-vendedor">
              <h2 id="t-por-vendedor">Por vendedor</h2>
              <table className="tabela tabela-fixa"><thead><tr><th scope="col">Vendedor</th><th scope="col" className="direita">Vendas</th><th scope="col" className="direita">Total</th>{verLucro ? <th scope="col" className="direita">Lucro</th> : null}</tr></thead>
                <tbody>{r.vendas.porVendedor.map((v) => <tr key={v.nome}><td data-rotulo="Vendedor">{v.nome}</td><td data-rotulo="Vendas" className="direita numero">{v.qtd}</td><td data-rotulo="Total" className="direita numero">{formatarReais(v.total)}</td>{verLucro ? <td data-rotulo="Lucro" className="direita numero">{formatarReais(v.lucro)}</td> : null}</tr>)}</tbody></table>
            </section>
            <section className="painel" aria-labelledby="t-por-forma">
              <h2 id="t-por-forma">Por forma de pagamento</h2>
              <table className="tabela tabela-fixa"><thead><tr><th scope="col">Forma</th><th scope="col" className="direita">Pagamentos</th><th scope="col" className="direita">Total</th></tr></thead>
                <tbody>{r.vendas.porForma.map((f) => <tr key={f.forma}><td data-rotulo="Forma">{ROTULO_FORMA_VENDA[f.forma as FormaVenda] ?? f.forma}</td><td data-rotulo="Pagamentos" className="direita numero">{f.qtd}</td><td data-rotulo="Total" className="direita numero">{formatarReais(f.total)}</td></tr>)}</tbody></table>
            </section>
          </div>
          <section className="painel" aria-labelledby="t-lista-vendas">
            <h2 id="t-lista-vendas">Vendas do período</h2>
            {r.vendas.vendas.length === 0 ? <p className="estado-vazio">Nenhuma venda no período.</p> : (
              <div className="tabela-rolavel"><table className="tabela"><thead><tr><th scope="col">Venda</th><th scope="col">Data</th><th scope="col">Cliente</th><th scope="col">Vendedor</th><th scope="col" className="direita">Total</th>{verLucro ? <th scope="col" className="direita">Lucro</th> : null}</tr></thead>
                <tbody>{r.vendas.vendas.map((v) => <tr key={v.id}><td data-rotulo="Venda"><Link href={`/vendas/${v.id}`}>VD {String(v.numero).padStart(6, '0')}</Link></td><td data-rotulo="Data" className="numero">{v.data}</td><td data-rotulo="Cliente">{v.cliente ?? 'Consumidor'}</td><td data-rotulo="Vendedor">{v.vendedor ?? '—'}</td><td data-rotulo="Total" className="direita numero">{formatarReais(v.total)}</td>{verLucro ? <td data-rotulo="Lucro" className={v.lucro < 0 ? 'direita numero texto-alerta' : 'direita numero'}>{formatarReais(v.lucro)}</td> : null}</tr>)}</tbody></table></div>
            )}
          </section>
        </>
      ) : null}

      {r.estoque ? (
        <>
          <div className="cartoes-resumo">
            <div className="cartao-numero"><span className="discreto">Aparelhos na loja</span><strong className="numero">{r.estoque.length}</strong></div>
            {verLucro ? <div className="cartao-numero"><span className="discreto">Custo do estoque</span><strong className="numero">{formatarReais(r.estoque.reduce((a, i) => a + i.custo, 0))}</strong></div> : null}
            <div className="cartao-numero"><span className="discreto">Valor de venda</span><strong className="numero">{formatarReais(r.estoque.reduce((a, i) => a + (i.preco ?? 0), 0))}</strong></div>
            <div className="cartao-numero"><span className="discreto">Parados há 90+ dias</span><strong className="numero texto-alerta">{r.estoque.filter((i) => i.dias >= 90).length}</strong></div>
          </div>
          <section className="painel" aria-labelledby="t-estoque-rel">
            <h2 id="t-estoque-rel">Aparelhos no estoque (mais parados primeiro)</h2>
            {r.estoque.length === 0 ? <p className="estado-vazio">Nenhum aparelho no estoque.</p> : (
              <div className="tabela-rolavel"><table className="tabela"><thead><tr><th scope="col">Aparelho</th><th scope="col">IMEI ou série</th><th scope="col" className="direita">Dias</th>{verLucro ? <th scope="col" className="direita">Custo</th> : null}<th scope="col" className="direita">Preço</th>{verLucro ? <th scope="col" className="direita">Margem</th> : null}</tr></thead>
                <tbody>{r.estoque.map((i) => {
                  const f = faixaParado(i.dias);
                  return (
                    <tr key={i.id}>
                      <td data-rotulo="Aparelho"><Link href={`/estoque/${i.id}`} className="link-aparelho">{i.descricao}</Link> <span className="discreto">{i.condicao}</span></td>
                      <td data-rotulo="IMEI ou série" className="numero">{i.imei ?? '—'}</td>
                      <td data-rotulo="Dias" className={f === 'parado' ? 'direita numero texto-alerta forte' : f === 'atencao' ? 'direita numero forte' : 'direita numero'}>{i.dias}</td>
                      {verLucro ? <td data-rotulo="Custo" className="direita numero">{formatarReais(i.custo)}</td> : null}
                      <td data-rotulo="Preço" className="direita numero">{i.preco === null ? 'sem preço' : formatarReais(i.preco)}</td>
                      {verLucro ? <td data-rotulo="Margem" className="direita numero">{i.preco === null ? '—' : margem(i.preco - i.custo, i.preco)}</td> : null}
                    </tr>
                  );
                })}</tbody></table></div>
            )}
          </section>
        </>
      ) : null}

      {r.os ? (
        <section className="painel" aria-labelledby="t-os-rel">
          <h2 id="t-os-rel">Assistência por técnico</h2>
          {r.os.length === 0 ? <p className="estado-vazio">Nenhuma OS no período.</p> : (
            <div className="tabela-rolavel"><table className="tabela"><thead><tr><th scope="col">Técnico</th><th scope="col" className="direita">Entregues no período</th><th scope="col" className="direita">Faturado</th>{verLucro ? <th scope="col" className="direita">Lucro</th> : null}<th scope="col" className="direita">Abertas agora</th></tr></thead>
              <tbody>{r.os.map((t) => <tr key={t.tecnico}><td data-rotulo="Técnico">{t.tecnico}</td><td data-rotulo="Entregues" className="direita numero">{t.entregues}</td><td data-rotulo="Faturado" className="direita numero">{formatarReais(t.faturado)}</td>{verLucro ? <td data-rotulo="Lucro" className="direita numero">{formatarReais(t.lucro)}</td> : null}<td data-rotulo="Abertas" className="direita numero">{t.abertas}</td></tr>)}</tbody></table></div>
          )}
        </section>
      ) : null}

      {r.crediario ? (
        <section className="painel" aria-labelledby="t-cred-rel">
          <h2 id="t-cred-rel">Crediário em aberto</h2>
          <p className="discreto">Total {formatarReais(r.crediario.reduce((a, p) => a + p.falta, 0))}, vencido {formatarReais(r.crediario.filter((p) => p.vencida).reduce((a, p) => a + p.falta, 0))}. <Link href="/financeiro/crediario" className="nao-imprimir">Receber e cobrar</Link></p>
          {r.crediario.length === 0 ? <p className="estado-vazio">Ninguém devendo no crediário.</p> : (
            <div className="tabela-rolavel"><table className="tabela"><thead><tr><th scope="col">Cliente</th><th scope="col">Parcela</th><th scope="col">Vencimento</th><th scope="col" className="direita">Falta</th></tr></thead>
              <tbody>{r.crediario.map((p, n) => <tr key={n}><td data-rotulo="Cliente">{p.cliente}</td><td data-rotulo="Parcela">{p.descricao.replace(/^Venda /, '')}</td><td data-rotulo="Vencimento" className={p.vencida ? 'numero texto-alerta' : 'numero'}>{p.vencimento}</td><td data-rotulo="Falta" className="direita numero">{formatarReais(p.falta)}</td></tr>)}</tbody></table></div>
          )}
        </section>
      ) : null}
    </div>
  );
}
