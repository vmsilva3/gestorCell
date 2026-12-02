import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ErroDominio, formatarReaisCurto, hojeNoFuso, larguraDasBarras, lerPeriodo, pode, ROTULO_FORMA_VENDA, type FormaVenda, type Periodo } from '@gestorcell/core';
import { BotaoOcultar, ProvedorOcultar, Valor } from '@/components/OcultarValores.tsx';
import { PainelNumeros } from '@/components/PainelNumeros.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { formatarPercentual } from '@/lib/formato.ts';
import { lerPainel } from '@/lib/inicio/dados.ts';
import { numerosHoje, numerosMes } from '@/lib/inicio/numeros.ts';
import { lerPainelRelatorios } from '@/lib/relatorios/dados.ts';

export const metadata: Metadata = { title: 'Painel da loja · GestorCell' };

const data = (iso: string) => iso.split('-').reverse().join('/');

/** Barras horizontais: rótulo, valor e a barra proporcional à maior. */
function Barras({ linhas, rotulo }: { linhas: { nome: string; valor: string; detalhe?: string; sensivel?: boolean; base: number }[]; rotulo: string }) {
  const larguras = larguraDasBarras(linhas.map((l) => l.base));
  return (
    <ul className="barras" aria-label={rotulo}>
      {linhas.map((l, i) => (
        <li key={l.nome}>
          <div className="barra-textos"><span>{l.nome}</span><strong><Valor texto={l.valor} />{l.detalhe ? <span className="barra-detalhe"> · {l.sensivel ? <Valor texto={l.detalhe} mascara="•••" /> : l.detalhe}</span> : null}</strong></div>
          <div className="barra-trilho" aria-hidden="true"><div className="barra-cheia" style={{ width: `${larguras[i]}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default async function PainelDaLoja({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string }> }) {
  const s = await exigirPermissaoTela('relatorios.ver');
  const q = await searchParams;
  const hoje = hojeNoFuso();
  let periodo: Periodo; let erroPeriodo = '';
  try { periodo = lerPeriodo(q.de, q.ate, hoje); } catch (e) { if (!(e instanceof ErroDominio)) throw e; erroPeriodo = e.message; periodo = lerPeriodo(undefined, undefined, hoje); }
  const [inicio, p] = await comEmpresa(contexto(s), async (tx) => [await lerPainel(tx, s.permissoes, hoje), await lerPainelRelatorios(tx, periodo, s.permissoes, hoje)] as const);
  const daHoje = numerosHoje(inicio.hoje);
  const doMes = numerosMes(inicio.mes, hoje, pode(s.permissoes, 'dados.custo_lucro'));
  const ocultar = (await cookies()).get('ocultar_valores')?.value === '1';
  const temValor = p.vendas !== null || p.crediario !== null || inicio.hoje.dinheiro !== undefined;
  const rapidos = [
    ...(p.os ? [{ rotulo: 'OS abertas', valor: String(p.os.abertas), href: '/assistencia', alerta: false }, { rotulo: 'OS prontas para entregar', valor: String(p.os.prontas), href: '/assistencia', alerta: false }] : []),
    ...(p.estoque ? [{ rotulo: 'Aparelhos na loja', valor: String(p.estoque.aparelhos), href: '/estoque', alerta: false }, { rotulo: 'Parados há 90+ dias', valor: String(p.estoque.parados), href: '/relatorios?tipo=estoque', alerta: p.estoque.parados > 0 }] : []),
    ...(p.crediario ? [{ rotulo: 'Crediário em aberto', valor: formatarReaisCurto(p.crediario.aberto), href: '/relatorios?tipo=crediario', alerta: false, dinheiro: true }, { rotulo: 'Crediário vencido', valor: formatarReaisCurto(p.crediario.vencido), href: '/financeiro/crediario', alerta: p.crediario.vencido > 0, dinheiro: true }] : []),
  ];

  return (
    <ProvedorOcultar ocultoInicial={ocultar}>
      <div className="pagina pagina-painel">
        <Link href="/relatorios" className="voltar">‹ Relatórios</Link>
        <header className="cabecalho-pagina cabecalho-com-acoes">
          <div>
            <h1>Painel da loja</h1>
            <p>Hoje, o mês até agora e o período escolhido, com o que foi registrado no sistema.</p>
          </div>
          {temValor ? <div className="acoes-cabecalho"><BotaoOcultar className="botao-neutro" /></div> : null}
        </header>

        {daHoje || doMes ? <div className="painel-topo"><PainelNumeros hoje={daHoje} mes={doMes} ocultoInicial={ocultar} /></div> : null}

        {rapidos.length ? (
          <section aria-labelledby="t-agora">
            <h2 id="t-agora" className="titulo-secao">Agora</h2>
            <ul className="numeros-rapidos">
              {rapidos.map((r) => (
                <li key={r.rotulo}><Link href={r.href}><span>{r.rotulo}</span><strong className={r.alerta ? 'texto-alerta' : undefined}>{'dinheiro' in r ? <Valor texto={r.valor} /> : r.valor}</strong></Link></li>
              ))}
            </ul>
          </section>
        ) : null}

        {p.vendas || p.margens ? (
          <section aria-labelledby="t-periodo" className="secao-periodo">
            <div className="topo-periodo">
              <h2 id="t-periodo" className="titulo-secao">De {data(periodo.de)} a {data(periodo.ate)}</h2>
              <form className="filtro-painel" action="/relatorios/painel">
                <div className="campo"><label htmlFor="painel-de">De</label><input id="painel-de" name="de" type="date" max={hoje} defaultValue={periodo.de} /></div>
                <div className="campo"><label htmlFor="painel-ate">Até</label><input id="painel-ate" name="ate" type="date" max={hoje} defaultValue={periodo.ate} /></div>
                <button type="submit" className="botao-neutro">Ver período</button>
              </form>
            </div>
            {erroPeriodo ? <p className="erro" role="alert">{erroPeriodo}</p> : null}
            {p.vendas && p.vendas.qtd === 0 ? <p className="estado-vazio">Nenhuma venda no período.</p> : null}
            <div className="graficos-painel">
              {p.vendas && p.vendas.qtd > 0 ? (
                <>
                  <section className="grafico-painel" aria-labelledby="t-formas">
                    <h3 id="t-formas">Formas de pagamento</h3>
                    <p className="discreto">{p.vendas.qtd} {p.vendas.qtd === 1 ? 'venda' : 'vendas'} · <Valor texto={formatarReaisCurto(p.vendas.total)} /></p>
                    <Barras rotulo="Total por forma de pagamento" linhas={p.vendas.porForma.map((f) => ({ nome: ROTULO_FORMA_VENDA[f.forma as FormaVenda] ?? f.forma, valor: formatarReaisCurto(f.total), base: f.total }))} />
                  </section>
                  <section className="grafico-painel" aria-labelledby="t-vendedores">
                    <h3 id="t-vendedores">Por vendedor</h3>
                    <p className="discreto">Total vendido por quem fez a venda.</p>
                    <Barras rotulo="Total por vendedor" linhas={p.vendas.porVendedor.map((v) => ({ nome: v.nome, valor: formatarReaisCurto(v.total), detalhe: `${v.qtd} ${v.qtd === 1 ? 'venda' : 'vendas'}`, base: v.total }))} />
                  </section>
                </>
              ) : null}
              {p.margens && p.margens.length ? (
                <section className="grafico-painel" aria-labelledby="t-margem">
                  <h3 id="t-margem">Margem por tipo</h3>
                  <p className="discreto">Preço menos custo dos itens, antes das taxas da maquininha.</p>
                  <Barras rotulo="Lucro por tipo de item" linhas={p.margens.map((m) => ({ nome: m.rotulo, valor: `${formatarReaisCurto(m.lucro)} de lucro`, detalhe: `margem ${formatarPercentual(m.margemBps)}`, sensivel: true, base: m.lucro }))} />
                </section>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </ProvedorOcultar>
  );
}
