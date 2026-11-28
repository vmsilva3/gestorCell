import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarReais, FORMAS_PAGAMENTO, pode, ROTULO_FORMA } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { caixaAbertoId, historicoCaixas, lerCaixa } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { AbrirCaixa, MovimentarCaixa } from './FormulariosCaixa.tsx';
import { Movimentos } from './Movimentos.tsx';

export const metadata: Metadata = { title: 'Caixa · GestorCell' };

export default async function Caixa() {
  const s = await exigirPermissaoTela('venda.criar');
  const verHistorico = pode(s.permissoes, 'financeiro.ver');
  const { caixa, historico } = await comEmpresa(contexto(s), async (tx) => {
    const id = await caixaAbertoId(tx);
    return { caixa: id ? await lerCaixa(tx, id) : null, historico: verHistorico ? await historicoCaixas(tx) : [] };
  });

  return (
    <div className="pagina">
      <header className="cabecalho-pagina cabecalho-com-acoes">
        <div>
          <h1>Caixa</h1>
          <p className="discreto">{caixa ? `Aberto em ${caixa.abertoEm}${caixa.abertoPor ? ` por ${caixa.abertoPor}` : ''}.` : 'O caixa está fechado.'}</p>
        </div>
        {caixa ? <Link href="/caixa/fechar" className="botao-principal botao-pequeno">Fechar caixa</Link> : null}
      </header>

      {!caixa ? (
        <section className="painel" aria-labelledby="t-abrir">
          <h2 id="t-abrir">Abrir o caixa</h2>
          <AbrirCaixa />
        </section>
      ) : (
        <>
          <section className="cartoes-resumo" aria-label="Esperado no caixa agora">
            {FORMAS_PAGAMENTO.map((f) => (
              <div key={f} className="cartao-numero">
                <span className="discreto">{f === 'dinheiro' ? 'Dinheiro na gaveta' : ROTULO_FORMA[f]}</span>
                <strong className="numero">{formatarReais(caixa.esperado[f])}</strong>
              </div>
            ))}
          </section>
          <section className="painel" aria-labelledby="t-mov">
            <h2 id="t-mov">Sangria ou suprimento</h2>
            <MovimentarCaixa />
          </section>
          <section className="painel" aria-labelledby="t-lista-mov">
            <h2 id="t-lista-mov">Movimentos de hoje</h2>
            <Movimentos movimentos={caixa.movimentos} />
          </section>
        </>
      )}

      {verHistorico ? (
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
