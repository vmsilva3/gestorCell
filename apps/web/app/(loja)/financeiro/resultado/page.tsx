import type { Metadata } from 'next';
import Link from 'next/link';
import { calcularDre, formatarReais, hojeNoFuso, limitesDoMes, pode, projetarFluxo, ROTULO_NATUREZA } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { formatarPercentual } from '@/lib/formato.ts';
import { dadosDre, dadosFluxo } from '@/lib/financeiro/resultado.ts';

export const metadata: Metadata = { title: 'Quanto sobrou · Givtec' };

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
function outroMes(m: string, delta: number): string {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}
const data = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');

export default async function QuantoSobrou({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const s = await exigirPermissaoTela('financeiro.ver');
  const hoje = hojeNoFuso();
  const { mes: m } = await searchParams;
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(m ?? '') ? m! : hoje.slice(0, 7);
  const { inicio, fim } = limitesDoMes(mes);
  const verLucro = pode(s.permissoes, 'dados.custo_lucro');
  const [entrada, fluxo] = await comEmpresa(contexto(s), async (tx) => [verLucro ? await dadosDre(tx, inicio, fim) : null, await dadosFluxo(tx, hoje)] as const);
  const dre = entrada ? calcularDre(entrada) : null;
  const previsto = projetarFluxo(fluxo.saldo, fluxo.contas, hoje);
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/financeiro" className="voltar">‹ Financeiro</Link>
        <h1>Quanto sobrou</h1>
        <p className="discreto">O resultado do mês e o dinheiro previsto para os próximos 90 dias.</p>
      </header>

      <section className="painel" aria-labelledby="t-dre">
        <div className="cabeca-linha">
          <h2 id="t-dre">Resultado de {nomeMes(mes)}</h2>
          <nav className="linha-acao" aria-label="Trocar o mês">
            <Link href={`/financeiro/resultado?mes=${outroMes(mes, -1)}`} className="botao-neutro botao-pequeno">‹ Mês anterior</Link>
            {mes < hoje.slice(0, 7) ? <Link href={`/financeiro/resultado?mes=${outroMes(mes, 1)}`} className="botao-neutro botao-pequeno">Próximo mês ›</Link> : null}
          </nav>
        </div>
        {!dre || !entrada ? <p className="aviso">Seu perfil não vê custo e lucro. Peça ao dono para ver o resultado do mês.</p> : (
          <>
            <dl className="linhas-resumo dre">
              <div><dt>Vendas ({entrada.qtdVendas})</dt><dd className="numero">{formatarReais(dre.vendas)}</dd></div>
              {dre.devolucoes ? <div><dt>(−) Devoluções</dt><dd className="numero">−{formatarReais(dre.devolucoes)}</dd></div> : null}
              <div><dt>(−) Custo do que foi vendido</dt><dd className="numero">−{formatarReais(dre.custo)}</dd></div>
              <div><dt>(−) Taxas de cartão</dt><dd className="numero">−{formatarReais(dre.taxas)}</dd></div>
              <div className="subtotal"><dt>Margem das vendas</dt><dd className="numero">{formatarReais(dre.margem)}</dd></div>
              <div><dt>(−) Despesas fixas</dt><dd className="numero">−{formatarReais(dre.despesasFixas)}</dd></div>
              <div><dt>(−) Despesas variáveis</dt><dd className="numero">−{formatarReais(dre.despesasVariaveis)}</dd></div>
              {dre.outrasReceitas ? <div><dt>(+) Outras receitas</dt><dd className="numero">{formatarReais(dre.outrasReceitas)}</dd></div> : null}
              <div className="total"><dt>Sobrou</dt><dd className={dre.sobrou < 0 ? 'numero texto-alerta' : 'numero'}>{formatarReais(dre.sobrou)}{dre.vendas ? ` · ${formatarPercentual(dre.margemLiquidaBps)}` : ''}</dd></div>
            </dl>
            <p className="ajuda">Vendas pela data da venda; despesas e outras receitas pelo vencimento. Compra de aparelhos e peças não é despesa: entra no custo quando vende. Brinde e frete lançados na venda também entram no custo, uma vez só.</p>
            {dre.porCategoria.length ? (
              <>
                <h3 className="subtitulo">Despesas por categoria</h3>
                <div className="tabela-rolavel">
                  <table className="tabela tabela-fixa">
                    <thead><tr><th scope="col">Categoria</th><th scope="col">Tipo</th><th scope="col" className="direita">Valor</th></tr></thead>
                    <tbody>
                      {dre.porCategoria.map((c) => (
                        <tr key={`${c.categoria}${c.natureza}`}>
                          <td data-rotulo="Categoria">{c.categoria}</td>
                          <td data-rotulo="Tipo">{c.natureza ? ROTULO_NATUREZA[c.natureza] : '—'}</td>
                          <td data-rotulo="Valor" className="direita numero">{formatarReais(c.valor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </>
        )}
      </section>

      <section className="painel" aria-labelledby="t-fluxo">
        <h2 id="t-fluxo">Fluxo de caixa previsto</h2>
        <p className="discreto">Saldo de hoje nas contas: <strong className="numero">{formatarReais(fluxo.saldo)}</strong>. Soma o que vence a receber e a pagar.</p>
        <div className="tabela-rolavel">
          <table className="tabela tabela-tablet">
            <thead><tr><th scope="col">Período</th><th scope="col" className="direita">Entradas</th><th scope="col" className="direita">Saídas</th><th scope="col" className="direita">Saldo no fim</th></tr></thead>
            <tbody>
              {previsto.faixas.map((f) => (
                <tr key={f.rotulo}>
                  <th scope="row" data-rotulo="Período">{f.rotulo} <span className="discreto">(até {data(f.ate)})</span></th>
                  <td data-rotulo="Entradas" className="direita numero">{formatarReais(f.entradas)}</td>
                  <td data-rotulo="Saídas" className="direita numero">−{formatarReais(f.saidas)}</td>
                  <td data-rotulo="Saldo no fim" className={f.saldoFinal < 0 ? 'direita numero texto-alerta forte' : 'direita numero forte'}>{formatarReais(f.saldoFinal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {previsto.vencidas.entradas || previsto.vencidas.saidas ? (
          <p className="aviso">Já vencidas e em aberto: {formatarReais(previsto.vencidas.entradas)} a receber e {formatarReais(previsto.vencidas.saidas)} a pagar. Não entram na previsão acima. <Link href="/financeiro?filtro=vencidas">Ver vencidas</Link></p>
        ) : null}
      </section>
    </div>
  );
}
