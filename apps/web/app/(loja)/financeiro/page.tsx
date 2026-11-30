import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarReais, hojeNoFuso, pode, ROTULO_NATUREZA, ROTULO_SITUACAO_LANCAMENTO, situacaoLancamento, type TipoLancamento } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarContas, resumoContas, type FiltroContas } from '@/lib/financeiro/dados.ts';
import { AcoesConta } from './AcoesConta.tsx';
import { contaPadraoDaBaixa, listarContasFinanceiras } from '@/lib/financeiro/contas.ts';

export const metadata: Metadata = { title: 'Financeiro · GestorCell' };

const FILTROS: [FiltroContas, string][] = [['abertas', 'Em aberto'], ['vencidas', 'Vencidas'], ['semana', 'Próximos 7 dias'], ['mes', 'Este mês'], ['pagas', 'Pagas']];
const data = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '—');

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ tipo?: string; filtro?: string; busca?: string; criada?: string }> }) {
  const s = await exigirPermissaoTela('financeiro.ver');
  const q = await searchParams;
  const tipo: TipoLancamento = q.tipo === 'receber' ? 'receber' : 'pagar';
  const filtro: FiltroContas = (FILTROS.map((f) => f[0]) as string[]).includes(q.filtro ?? '') ? (q.filtro as FiltroContas) : 'abertas';
  const busca = (q.busca ?? '').slice(0, 80);
  const hoje = hojeNoFuso();
  const [contas, resumo, contasDinheiro, contaPadrao] = await comEmpresa(contexto(s), async (tx) => [
    await listarContas(tx, tipo, filtro, hoje, busca), await resumoContas(tx, tipo, hoje), await listarContasFinanceiras(tx, true), await contaPadraoDaBaixa(tx),
  ] as const);
  const opcoesConta = contasDinheiro.map((c) => ({ id: c.id, nome: c.nome }));
  const podeEditar = pode(s.permissoes, 'financeiro.editar');
  const url = (m: Record<string, string>) => `/financeiro?${new URLSearchParams({ tipo, filtro, ...(busca ? { busca } : {}), ...m })}`;
  const verbo = tipo === 'pagar' ? 'pagar' : 'receber';
  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Financeiro</h1>
          <p className="discreto">Contas a pagar e a receber da loja. As de entrada e de cartão entram sozinhas.</p>
        </div>
        <div className="acoes-cabecalho">
          <Link href="/financeiro/contas" className="botao-neutro botao-pequeno">Contas e saldos</Link>
          <Link href="/financeiro/resultado" className="botao-neutro botao-pequeno">Quanto sobrou</Link>
          <Link href="/financeiro/crediario" className="botao-neutro botao-pequeno">Crediário</Link>
          {podeEditar ? <Link href={`/financeiro/nova?tipo=${tipo}`} className="botao-principal botao-pequeno">Nova conta {tipo === 'pagar' ? 'a pagar' : 'a receber'}</Link> : null}
        </div>
      </header>
      {q.criada ? <p className="aviso-ok" role="status">Conta lançada.</p> : null}
      <nav className="abas-estoque" aria-label="Pagar ou receber">
        <Link href="/financeiro?tipo=pagar" className="aba" aria-current={tipo === 'pagar' ? 'page' : undefined}>A pagar</Link>
        <Link href="/financeiro?tipo=receber" className="aba" aria-current={tipo === 'receber' ? 'page' : undefined}>A receber</Link>
      </nav>
      <div className="cartoes-resumo">
        <div className="cartao-numero"><span className="discreto">Vencido</span><strong className={resumo.vencido ? 'texto-alerta numero' : 'numero'}>{formatarReais(resumo.vencido)}</strong></div>
        <div className="cartao-numero"><span className="discreto">Vence hoje</span><strong className="numero">{formatarReais(resumo.hoje)}</strong></div>
        <div className="cartao-numero"><span className="discreto">Próximos 7 dias</span><strong className="numero">{formatarReais(resumo.semana)}</strong></div>
        <div className="cartao-numero"><span className="discreto">Falta {verbo} no mês</span><strong className="numero">{formatarReais(resumo.mes)}</strong></div>
      </div>
      <section className="painel" aria-labelledby="t-contas">
        <h2 id="t-contas" className="visualmente-oculto">Contas {tipo === 'pagar' ? 'a pagar' : 'a receber'}</h2>
        <div className="barra-filtros">
          <nav className="filtros-situacao filtros-rolaveis" aria-label="Filtrar contas">
            {FILTROS.map(([v, r]) => <Link key={v} href={url({ filtro: v })} className="pilula" aria-current={filtro === v ? 'page' : undefined}>{r}</Link>)}
          </nav>
          <form className="busca-estoque" action="/financeiro">
            <input type="hidden" name="tipo" value={tipo} />
            <input type="hidden" name="filtro" value={filtro} />
            <label htmlFor="busca-contas" className="visualmente-oculto">Buscar conta</label>
            <input id="busca-contas" name="busca" defaultValue={busca} placeholder="Descrição, categoria ou pessoa" />
            <button type="submit" className="botao-neutro botao-pequeno">Buscar</button>
          </form>
        </div>
        {contas.length === 0 ? <p className="estado-vazio">Nenhuma conta aqui.{podeEditar && filtro === 'abertas' ? ' Lance o aluguel, a internet e as outras contas da loja.' : ''}</p> : (
          <ul className="lista-contas">
            {contas.map((c) => {
              const sit = situacaoLancamento(c, hoje);
              const falta = c.valor - c.valorPago;
              return (
                <li key={c.id} className="conta">
                  <div className="conta-dados">
                    <span className="forte">{c.descricao}</span>
                    <span className="discreto">
                      {[c.categoria, c.natureza ? ROTULO_NATUREZA[c.natureza] : null, c.pessoa, c.origem === 'manual' ? null : c.origem === 'venda' ? 'Cartão de venda' : c.origem === 'entrada' ? 'Entrada de aparelhos' : c.origem === 'migracao' ? 'Sistema anterior' : 'OS'].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  <div className="conta-valores">
                    <span className="numero forte">{formatarReais(c.valor)}</span>
                    {c.valorPago > 0 && !c.pagoEm ? <span className="discreto numero">falta {formatarReais(falta)}</span> : null}
                    <span className="discreto">{c.pagoEm ? `pago em ${data(c.pagoEm)}` : `vence ${data(c.vencimento)}`}</span>
                    <span className={`situacao situacao-conta-${sit}`}>{ROTULO_SITUACAO_LANCAMENTO[sit]}</span>
                  </div>
                  {podeEditar && !c.pagoEm && !c.canceladoEm ? (
                    <AcoesConta id={c.id} descricao={c.descricao} falta={falta} hoje={hoje} verbo={verbo} podeCancelar={c.origem === 'manual' && c.valorPago === 0}
                      contas={opcoesConta} contaPadrao={contaPadrao ?? opcoesConta[0]?.id ?? ''} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
