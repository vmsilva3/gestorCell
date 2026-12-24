'use client';

import { useState, useTransition } from 'react';
import { formatarReais, lerReais } from '@gestorcell/core';
import { entregarOsAcao } from '@/lib/os/acoesEntrega.ts';

type Forma = 'dinheiro' | 'pix' | 'debito' | 'credito';
interface MaquininhaEntrega { id: string; nome: string; parcelas: number; padrao: boolean }
interface Pg { forma: Forma; valor: string; maquininhaId: string; parcelas: string }

const ROTULO: Record<Forma, string> = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito' };
const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');
function centavos(t: string): number | null {
  if (!t.trim()) return 0;
  try { return lerReais(t); } catch { return null; }
}

/** Entrega da OS: cobra o orçamento (se houver), laudo e garantia do reparo. */
export function Entregar({ osId, cobrar, total, sinal = 0, maquininhas, garantiaPadrao, caixaAberto, podeVender }: {
  osId: string; cobrar: boolean; total: number; sinal?: number; maquininhas: MaquininhaEntrega[]; garantiaPadrao: number; caixaAberto: boolean; podeVender: boolean;
}) {
  const padrao = maquininhas.find((m) => m.padrao) ?? maquininhas[0];
  const [desconto, setDesconto] = useState('');
  const [pgs, setPgs] = useState<Pg[]>(total - sinal > 0 ? [{ forma: 'pix', valor: reais(total - sinal), maquininhaId: padrao?.id ?? '', parcelas: '1' }] : []);
  const [laudo, setLaudo] = useState('');
  const [garantia, setGarantia] = useState(String(cobrar ? garantiaPadrao : 0));
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, iniciar] = useTransition();

  const d = centavos(desconto);
  const aPagar = total - (d ?? 0) - sinal;
  const pago = pgs.reduce((a, p) => a + (centavos(p.valor) ?? 0), 0);
  const falta = aPagar - pago;

  function mudar(n: number, m: Partial<Pg>) {
    setPgs((x) => x.map((p, i) => (i === n ? { ...p, ...m } : p)));
  }

  function entregar() {
    setErro('');
    const pagamentos = cobrar ? pgs.map((p) => ({
      forma: p.forma, valor: centavos(p.valor),
      ...(p.forma === 'debito' || p.forma === 'credito' ? { maquininhaId: p.maquininhaId } : {}),
      ...(p.forma === 'credito' ? { parcelas: Number(p.parcelas) } : {}),
    })) : [];
    if (pagamentos.some((p) => p.valor === null)) { setErro('Confira o valor de cada pagamento.'); return; }
    iniciar(async () => {
      const r = await entregarOsAcao({ osId, desconto: cobrar ? desconto : '', pagamentos, laudo, garantia });
      if (r.erro) setErro(r.erro); else setOk(r.ok ?? 'OS entregue.');
    });
  }

  if (ok) return <p className="aviso-ok" role="status">{ok}</p>;
  if (cobrar && !podeVender) return <p className="aviso">Seu perfil não recebe pagamento. Peça a quem vende para entregar esta OS.</p>;
  if (cobrar && !caixaAberto) return <p className="aviso">Abra o caixa para receber o pagamento e entregar a OS.</p>;

  return (
    <div className="formulario-acao sem-borda" aria-label="Entregar ao cliente">
      {cobrar ? (
        <>
          <dl className="linhas-resumo">
            <div><dt>Orçamento</dt><dd className="numero">{formatarReais(total)}</dd></div>
            {d ? <div><dt>Desconto</dt><dd className="numero">− {formatarReais(d)}</dd></div> : null}
            {sinal ? <div><dt>Sinal já pago</dt><dd className="numero">− {formatarReais(sinal)}</dd></div> : null}
            <div className="total"><dt>A pagar</dt><dd className="numero">{formatarReais(Math.max(0, aPagar))}</dd></div>
          </dl>
          <div className="grade-campos">
            <div className="campo">
              <label htmlFor="entrega-desconto">Desconto (R$)</label>
              <input id="entrega-desconto" inputMode="decimal" value={desconto} placeholder="0,00" onChange={(e) => setDesconto(e.target.value)} />
            </div>
          </div>
          <ul className="pagamentos-pdv">
            {pgs.map((p, n) => (
              <li key={n} className="pagamento-pdv">
                <div className="grade-campos">
                  <div className="campo">
                    <label htmlFor={`entrega-forma-${n}`}>Forma {pgs.length > 1 ? n + 1 : ''}</label>
                    <select id={`entrega-forma-${n}`} value={p.forma} onChange={(e) => mudar(n, { forma: e.target.value as Forma })}>
                      {(Object.keys(ROTULO) as Forma[]).map((f) => <option key={f} value={f} disabled={(f === 'debito' || f === 'credito') && maquininhas.length === 0}>{ROTULO[f]}</option>)}
                    </select>
                  </div>
                  <div className="campo">
                    <label htmlFor={`entrega-valor-${n}`}>Valor (R$)</label>
                    <input id={`entrega-valor-${n}`} inputMode="decimal" value={p.valor} onChange={(e) => mudar(n, { valor: e.target.value })} />
                  </div>
                  {p.forma === 'debito' || p.forma === 'credito' ? (
                    <div className="campo">
                      <label htmlFor={`entrega-maq-${n}`}>Maquininha</label>
                      <select id={`entrega-maq-${n}`} value={p.maquininhaId} onChange={(e) => mudar(n, { maquininhaId: e.target.value })}>
                        {maquininhas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                      </select>
                    </div>
                  ) : null}
                  {p.forma === 'credito' ? (
                    <div className="campo">
                      <label htmlFor={`entrega-parcelas-${n}`}>Parcelas</label>
                      <select id={`entrega-parcelas-${n}`} value={p.parcelas} onChange={(e) => mudar(n, { parcelas: e.target.value })}>
                        {Array.from({ length: maquininhas.find((m) => m.id === p.maquininhaId)?.parcelas ?? 1 }, (_, i) => <option key={i} value={i + 1}>{i + 1}x</option>)}
                      </select>
                    </div>
                  ) : null}
                </div>
                {pgs.length > 1 || sinal > 0 ? <button type="button" className="link-botao link-perigo" onClick={() => setPgs((x) => x.filter((_, i) => i !== n))}>Tirar pagamento</button> : null}
              </li>
            ))}
          </ul>
          <div className="linha-acao">
            <button type="button" className="botao-neutro botao-pequeno" onClick={() => setPgs((x) => [...x, { forma: 'dinheiro', valor: falta > 0 ? reais(falta) : '', maquininhaId: padrao?.id ?? '', parcelas: '1' }])}>
              Dividir em outra forma
            </button>
            <span className={falta === 0 ? 'discreto' : 'texto-alerta'} role="status">
              {falta === 0 ? 'Pagamento fechado.' : falta > 0 ? `Falta ${formatarReais(falta)}` : `Troco ${formatarReais(-falta)} (só em dinheiro)`}
            </span>
          </div>
        </>
      ) : <p className="ajuda">Nada a cobrar nesta OS.</p>}
      <div className="campo">
        <label htmlFor="entrega-laudo">Laudo técnico</label>
        <textarea id="entrega-laudo" rows={3} maxLength={1000} value={laudo} onChange={(e) => setLaudo(e.target.value)} placeholder="O que foi feito e testado." />
        <p className="ajuda">Sai no comprovante de entrega e no link do cliente.</p>
      </div>
      {cobrar ? (
        <div className="grade-campos">
          <div className="campo">
            <label htmlFor="entrega-garantia">Garantia do reparo (dias)</label>
            <input id="entrega-garantia" inputMode="numeric" value={garantia} onChange={(e) => setGarantia(e.target.value)} />
          </div>
        </div>
      ) : null}
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      <div className="linha-acao">
        <button type="button" className="botao-principal botao-pequeno" disabled={enviando} onClick={entregar}>{enviando ? 'Entregando…' : 'Entregar ao cliente'}</button>
      </div>
    </div>
  );
}
