import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarReais, pode, totaisDoDinheiro } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { avisoDoCaixa, caixaAbertoId, historicoCaixas, lerCaixa } from '@/lib/caixa/dados.ts';
import { aReceberDasMaquininhas, vendasDeHoje } from '@/lib/caixa/painel.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { listarContasFinanceiras, type ContaFinanceira } from '@/lib/financeiro/contas.ts';
import { AbrirCaixa } from './FormulariosCaixa.tsx';
import { Movimentos } from './Movimentos.tsx';
import { PainelFechamento } from './PainelFechamento.tsx';

export const metadata: Metadata = { title: 'Caixa e contas · Givtec' };

const DIA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit' });

function recebe(c: ContaFinanceira): string {
  if (c.padraoDinheiro && c.padraoPix) return 'Dinheiro e Pix';
  if (c.padraoDinheiro) return 'Dinheiro';
  if (c.padraoPix) return 'Pix';
  return '—';
}

export default async function Caixa() {
  const s = await exigirPermissaoTela('venda.criar');
  const verFinanceiro = pode(s.permissoes, 'financeiro.ver');
  const verFaturamento = pode(s.permissoes, 'dados.faturamento');
  const { aviso, caixa, historico, vendas, contas, maquininhas } = await comEmpresa(contexto(s), async (tx) => {
    const id = await caixaAbertoId(tx);
    return {
      aviso: await avisoDoCaixa(tx),
      caixa: id ? await lerCaixa(tx, id) : null,
      historico: verFinanceiro ? await historicoCaixas(tx) : [],
      vendas: verFaturamento ? await vendasDeHoje(tx) : null,
      contas: verFinanceiro ? await listarContasFinanceiras(tx, true) : [],
      maquininhas: verFinanceiro ? await aReceberDasMaquininhas(tx) : [],
    };
  });

  const ondeEsta = verFinanceiro ? (
    <section className="painel caixa-contas" aria-labelledby="t-onde">
      <h2 id="t-onde">Onde está o dinheiro</h2>
      <div className="tabela-rolavel">
        <table className="tabela">
          <thead><tr><th scope="col">Conta</th><th scope="col">Recebe</th><th scope="col" className="direita">Saldo hoje</th><th scope="col" className="direita">A receber (30 dias)</th></tr></thead>
          <tbody>
            {contas.map((c) => (
              <tr key={c.id}>
                <th scope="row" data-rotulo="Conta"><Link href={`/financeiro/contas/${c.id}`}>{c.nome}</Link></th>
                <td data-rotulo="Recebe">{recebe(c)}</td>
                <td data-rotulo="Saldo hoje" className="direita numero">{formatarReais(c.saldo)}</td>
                <td data-rotulo="A receber (30 dias)" className="direita numero">—</td>
              </tr>
            ))}
            {maquininhas.map((m) => (
              <tr key={m.id}>
                <th scope="row" data-rotulo="Conta">{m.nome}</th>
                <td data-rotulo="Recebe">Débito e crédito</td>
                <td data-rotulo="Saldo hoje" className="direita numero">—</td>
                <td data-rotulo="A receber (30 dias)" className="direita numero">{m.aReceber ? formatarReais(m.aReceber) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="linha-acao">
        <Link href="/financeiro/contas#t-transferir" className="botao-neutro">Transferir entre contas</Link>
        <Link href="/financeiro/contas#t-nova-conta-fin" className="botao-neutro">Nova conta</Link>
      </div>
      <p className="aviso-info">
        O dinheiro e o Pix conferidos no fechamento entram na conta escolhida em <Link href="/financeiro/contas#t-contas-caixa">Financeiro › Contas</Link>.
        O cartão aparece na maquininha até a data prevista de cada venda, já sem a taxa.
      </p>
    </section>
  ) : null;

  const totais = caixa ? totaisDoDinheiro(caixa.movimentos) : null;

  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <h1>Caixa e contas</h1>
        <p className="discreto">
          {caixa ? `Aberto em ${caixa.abertoEm}${caixa.abertoPor ? ` por ${caixa.abertoPor}` : ''}. ` : 'O caixa está fechado. '}
          Fechamento do dia com conferência por forma de pagamento{verFinanceiro ? ' e o saldo de cada conta' : ''}.
        </p>
      </header>

      {caixa && totais ? (
        <>
          {aviso.esquecido ? (
            <p className="aviso-atencao" role="status">
              <b>Caixa aberto há mais de 24 horas</b> (desde {aviso.desde}). Conte o dinheiro e feche este caixa, depois abra outro, para não misturar dias diferentes no mesmo fechamento.
            </p>
          ) : null}
          <PainelFechamento
            id={caixa.id}
            dia={DIA.format(new Date())}
            esperado={caixa.esperado}
            topo={{ vendas, entradas: totais.entradas, saidas: totais.saidas, rotuloSaidas: totais.rotuloSaidas }}
          >
            {ondeEsta}
          </PainelFechamento>
          <section className="painel" aria-labelledby="t-lista-mov">
            <h2 id="t-lista-mov">Movimentos deste caixa</h2>
            <Movimentos movimentos={caixa.movimentos} />
          </section>
        </>
      ) : (
        <div className="caixa-colunas">
          <section className="painel caixa-fechar" aria-labelledby="t-abrir">
            <h2 id="t-abrir">Abrir o caixa</h2>
            <AbrirCaixa />
          </section>
          {ondeEsta}
        </div>
      )}

      {verFinanceiro ? (
        <section className="painel" aria-labelledby="t-hist-caixa">
          <h2 id="t-hist-caixa">Caixas fechados</h2>
          {historico.length === 0 ? <p className="estado-vazio">Nenhum caixa fechado ainda.</p> : (
            <ul className="lista-escolha">
              {historico.map((h) => (
                <li key={h.id} className="linha-historico">
                  <Link href={`/caixa/${h.id}`}>{h.fechadoEm}</Link>
                  <span className={h.diferenca ? 'texto-alerta numero' : 'discreto'}>
                    {h.diferenca ? `Diferença ${formatarReais(h.diferenca)}` : 'Sem diferença'}
                  </span>
                  <span className="discreto">{h.quem ?? ''}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
