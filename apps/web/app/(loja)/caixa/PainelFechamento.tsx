'use client';

import { useActionState, useMemo, useState, type ReactNode } from 'react';
import {
  conferirFechamento, ErroDominio, FORMAS_PAGAMENTO, formatarReais, lerReais, ROTULO_FORMA,
  type Centavos, type FormaPagamento, type PorForma,
} from '@gestorcell/core';
import { fecharCaixaAcao, type EstadoCaixa } from '@/lib/caixa/acoes.ts';
import { Confirmar } from '@/components/Confirmar.tsx';
import { MovimentarCaixa } from './FormulariosCaixa.tsx';

export interface Topo {
  /** null: a pessoa não vê o faturamento da loja (`dados.faturamento`). */
  vendas: { quantidade: number; total: Centavos } | null;
  entradas: Centavos;
  saidas: Centavos;
  rotuloSaidas: string;
}

const CONFERIDO: Record<Exclude<FormaPagamento, 'dinheiro'>, string> = {
  pix: 'Conferido pelo extrato', debito: 'Conferido na maquininha', credito: 'Conferido na maquininha',
};

function lerTexto(t: string | undefined): Centavos | null {
  const v = t?.trim();
  if (!v) return null;
  try {
    const c = lerReais(v);
    return c < 0 ? null : c;
  } catch (e) {
    if (e instanceof ErroDominio) return null;
    throw e;
  }
}

function emReais(d: Centavos): string {
  return d === 0 ? 'Confere' : `${d > 0 ? '+' : '−'} ${formatarReais(Math.abs(d))}`;
}

/**
 * Cartões do topo e o fechamento, como no protótipo. O dinheiro se conta
 * (o esperado aparece depois de digitar); Pix e cartões já vêm como
 * "Confere" e só pedem o valor quando a pessoa diz que não bate. O servidor
 * recalcula o esperado ao fechar.
 */
export function PainelFechamento({ id, dia, esperado, topo, children }: {
  id: string; dia: string; esperado: PorForma; topo: Topo; children?: ReactNode;
}) {
  const [estado, acao, enviando] = useActionState<EstadoCaixa, FormData>(fecharCaixaAcao, {});
  const formas = FORMAS_PAGAMENTO.filter((f) => f === 'dinheiro' || esperado[f] !== 0);
  const [texto, setTexto] = useState<Partial<Record<FormaPagamento, string>>>({});
  const [naoBate, setNaoBate] = useState<Partial<Record<FormaPagamento, boolean>>>({});
  const [motivo, setMotivo] = useState('');
  const [mov, setMov] = useState<'sangria' | 'suprimento' | null>(null);

  const conf = useMemo(() => {
    const contado: Partial<PorForma> = {};
    for (const f of formas) {
      if (f !== 'dinheiro' && !naoBate[f]) continue; // confere: vale o esperado
      const v = lerTexto(texto[f]);
      if (v === null) return null;
      contado[f] = v;
    }
    return conferirFechamento(esperado, contado);
  }, [texto, naoBate, esperado, formas]);
  const dinheiroDigitado = lerTexto(texto.dinheiro) !== null;

  return (
    <>
      <section className="cartoes-resumo cartoes-caixa" aria-label="Resumo do caixa">
        {topo.vendas ? (
          <div className="cartao-numero">
            <span className="discreto">Vendas hoje</span>
            <strong className="numero">{formatarReais(topo.vendas.total)}</strong>
            <span className="discreto">{topo.vendas.quantidade} {topo.vendas.quantidade === 1 ? 'venda' : 'vendas'}</span>
          </div>
        ) : null}
        <div className="cartao-numero">
          <span className="discreto">Entradas no caixa</span>
          <strong className="numero">{formatarReais(topo.entradas)}</strong>
          <span className="discreto">dinheiro</span>
        </div>
        <div className="cartao-numero">
          <span className="discreto">Saídas</span>
          <strong className="numero">{formatarReais(topo.saidas)}</strong>
          <span className="discreto">{topo.rotuloSaidas || 'nenhuma'}</span>
        </div>
        <div className="cartao-numero" aria-live="polite">
          <span className="discreto">Diferença</span>
          <strong className={conf && conf.total !== 0 ? 'numero texto-alerta' : 'numero'}>{conf ? emReais(conf.total) : '—'}</strong>
          <span className="discreto">{!conf ? 'conte o dinheiro' : conf.precisaMotivo ? 'precisa de motivo' : 'sem diferença'}</span>
        </div>
      </section>

      <div className="caixa-colunas">
        <section className="painel caixa-fechar" aria-labelledby="t-fechar">
          <h2 id="t-fechar">Fechar caixa · {dia}</h2>
          <form action={acao} className="formulario-acao sem-borda" noValidate>
            <input type="hidden" name="id" value={id} />
            <div className="tabela-rolavel">
              <table className="tabela tabela-fechar">
                <thead><tr><th scope="col">Forma</th><th scope="col" className="direita">Esperado</th><th scope="col" className="direita">Contado</th><th scope="col" className="direita">Diferença</th></tr></thead>
                <tbody>
                  {formas.map((f) => {
                    const digita = f === 'dinheiro' || naoBate[f];
                    const d = conf?.diferenca[f];
                    return (
                      <tr key={f}>
                        <th scope="row" data-rotulo="Forma">{ROTULO_FORMA[f]}</th>
                        <td data-rotulo="Esperado" className="direita numero">
                          {f === 'dinheiro' && !dinheiroDigitado ? <span className="discreto">aparece depois de contar</span> : formatarReais(esperado[f])}
                        </td>
                        <td data-rotulo="Contado" className="direita">
                          {digita ? (
                            <>
                              <label htmlFor={`contado-${f}`} className="visualmente-oculto">{f === 'dinheiro' ? 'Dinheiro contado na gaveta (R$)' : `Valor conferido em ${ROTULO_FORMA[f]} (R$)`}</label>
                              <input id={`contado-${f}`} name={`contado_${f}`} inputMode="decimal" placeholder="0,00" className="numero campo-tabela"
                                value={texto[f] ?? ''} onChange={(e) => setTexto((x) => ({ ...x, [f]: e.target.value }))} />
                            </>
                          ) : (
                            <span className="conferido">
                              <span className="discreto">{CONFERIDO[f as Exclude<FormaPagamento, 'dinheiro'>]}</span>
                              <button type="button" className="link-acao" onClick={() => setNaoBate((x) => ({ ...x, [f]: true }))}>Não bate</button>
                            </span>
                          )}
                        </td>
                        <td data-rotulo="Diferença" className="direita numero">
                          {d === undefined ? '—' : d === 0 ? <span className="situacao situacao-confere">ok</span> : <b className="texto-alerta">{emReais(d)}</b>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {conf?.precisaMotivo ? (
              <div className="campo">
                <label htmlFor="motivo">Motivo da diferença</label>
                <input id="motivo" name="motivo" required maxLength={500} placeholder="Troco dado a mais, venda não registrada…" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              </div>
            ) : <input type="hidden" name="motivo" value="" />}
            {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
            <div className="linha-acao acoes-fechar">
              {conf && conf.total !== 0 ? (
                <Confirmar rotulo="Fechar caixa" titulo={`Fechar o caixa com diferença de ${emReais(conf.total)}?`}
                  confirmar="Fechar com diferença" classeBotao="botao-principal" enviando={enviando} textoEnviando="Fechando…">
                  <p>A diferença fica registrada no fechamento{motivo.trim() ? `, com o motivo “${motivo.trim()}”` : ''}, e vai no resumo para o dono.</p>
                  <p>Depois de fechado, o caixa não reabre. Se a contagem estiver errada, volte e conte de novo.</p>
                </Confirmar>
              ) : (
                <button type="submit" className="botao-principal" disabled={enviando || !conf}>{enviando ? 'Fechando…' : 'Fechar caixa'}</button>
              )}
              <p className="ajuda proximo-passo">Na próxima tela você envia o resumo ao dono.</p>
              <button type="button" className="botao-neutro" aria-expanded={mov === 'sangria'} onClick={() => setMov(mov === 'sangria' ? null : 'sangria')}>Sangria</button>
              <button type="button" className="botao-neutro" aria-expanded={mov === 'suprimento'} onClick={() => setMov(mov === 'suprimento' ? null : 'suprimento')}>Suprimento</button>
            </div>
          </form>
          {mov ? (
            <div className="caixa-movimentar">
              <h3>{mov === 'sangria' ? 'Sangria (tirar dinheiro)' : 'Suprimento (pôr dinheiro)'}</h3>
              <MovimentarCaixa key={mov} tipo={mov} />
            </div>
          ) : null}
          <p className="ajuda">Depois de fechado, o caixa não muda mais. Para vender de novo, abra outro.</p>
        </section>
        {children}
      </div>
    </>
  );
}
