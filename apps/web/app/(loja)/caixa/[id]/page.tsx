import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FORMAS_PAGAMENTO, formatarReais, ROTULO_FORMA } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { lerCaixa } from '@/lib/caixa/dados.ts';
import { resumoParaDono } from '@/lib/caixa/painel.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { Movimentos } from '../Movimentos.tsx';

export const metadata: Metadata = { title: 'Fechamento do caixa · GestorCell' };

export default async function FechamentoCaixa({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fechado?: string }> }) {
  const s = await exigirPermissaoTela('venda.criar');
  const { id } = await params;
  const { fechado } = await searchParams;
  const { caixa, resumo } = await comEmpresa(contexto(s), async (tx) => {
    const c = await lerCaixa(tx, id);
    return { caixa: c, resumo: c ? await resumoParaDono(tx, c) : null };
  });
  if (!caixa) notFound();
  if (caixa.status === 'aberto') redirect('/caixa');
  const c = caixa.conferencia;
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/caixa" className="voltar">‹ Caixa</Link>
        <h1>Fechamento do caixa</h1>
        <p className="discreto">Aberto em {caixa.abertoEm}{caixa.abertoPor ? ` por ${caixa.abertoPor}` : ''} · fechado em {caixa.fechadoEm}{caixa.fechadoPor ? ` por ${caixa.fechadoPor}` : ''}.</p>
      </header>
      {resumo ? (
        <section className="painel" aria-labelledby="t-resumo">
          <h2 id="t-resumo">{fechado ? 'Caixa fechado. Envie o resumo ao dono' : 'Resumo para o dono'}</h2>
          <pre className="resumo-whatsapp">{resumo.texto}</pre>
          <div className="linha-acao">
            <a href={resumo.link} target="_blank" rel="noopener noreferrer" className="botao-principal">{resumo.temNumero ? 'Enviar resumo ao dono no WhatsApp' : 'Enviar resumo no WhatsApp'}</a>
          </div>
          {resumo.temNumero ? null : (
            <p className="ajuda">O WhatsApp abre para você escolher o contato. Para ir direto ao dono, cadastre o número em <Link href="/configuracoes?aba=loja#t-resumo-caixa">Configurações › Loja</Link>.</p>
          )}
        </section>
      ) : null}
      {c ? (
        <section className="painel" aria-labelledby="t-conf">
          <h2 id="t-conf">Conferência</h2>
          {c.diferenca === 0 ? <p className="aviso-ok" role="status">Fechou sem diferença.</p>
            : <p className="aviso-erro" role="status">Diferença de {formatarReais(c.diferenca)}. Motivo: {c.motivo}</p>}
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th scope="col">Forma</th><th scope="col" className="direita">Esperado</th><th scope="col" className="direita">Contado</th><th scope="col" className="direita">Diferença</th></tr></thead>
              <tbody>
                {FORMAS_PAGAMENTO.filter((f) => caixa.esperado[f] !== 0 || c.contado[f] !== 0 || f === 'dinheiro').map((f) => {
                  const d = c.contado[f] - caixa.esperado[f];
                  return (
                    <tr key={f}>
                      <th scope="row" data-rotulo="Forma">{ROTULO_FORMA[f]}</th>
                      <td data-rotulo="Esperado" className="direita numero">{formatarReais(caixa.esperado[f])}</td>
                      <td data-rotulo="Contado" className="direita numero">{formatarReais(c.contado[f])}</td>
                      <td data-rotulo="Diferença" className={d ? 'direita numero texto-alerta forte' : 'direita numero'}>{d === 0 ? 'Confere' : `${d > 0 ? '+' : ''}${formatarReais(d)}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <section className="painel" aria-labelledby="t-mov-fech">
        <h2 id="t-mov-fech">Movimentos</h2>
        <Movimentos movimentos={caixa.movimentos} />
      </section>
    </div>
  );
}
