'use client';

import { useMemo, useState } from 'react';
import { ErroDominio, formatarPercentualBps, formatarReais, lerReais, simularCobranca, textoSimulacao } from '@gestorcell/core';

interface Maq { id: string; nome: string; debitoBps: number; creditoBps: number[]; padrao: boolean }

/** O lojista diz quanto quer receber; a tela mostra quanto cobrar em cada forma. Conta feita no core, aqui mesmo no navegador. */
export function Calculadora({ maquininhas, verLiquido }: { maquininhas: Maq[]; verLiquido: boolean }) {
  const [valor, setValor] = useState('');
  const [maqId, setMaqId] = useState(maquininhas.find((m) => m.padrao)?.id ?? maquininhas[0]?.id ?? '');
  const [copiado, setCopiado] = useState(false);
  const maq = maquininhas.find((m) => m.id === maqId);

  const r = useMemo(() => {
    if (!valor.trim() || !maq) return null;
    try {
      const centavos = lerReais(valor);
      if (centavos <= 0) return { erro: 'Digite um valor maior que zero.' };
      return { linhas: simularCobranca(centavos, { debitoBps: maq.debitoBps, creditoBps: maq.creditoBps }) };
    } catch (e) {
      if (e instanceof ErroDominio) return { erro: e.message };
      throw e;
    }
  }, [valor, maq]);

  async function copiar() {
    if (!r || !('linhas' in r)) return;
    try {
      await navigator.clipboard.writeText(textoSimulacao(r.linhas, formatarReais));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <section className="painel" aria-labelledby="t-calc">
      <h2 id="t-calc" className="visualmente-oculto">Simulação</h2>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="quero-receber">Quero receber (R$)</label>
          <input id="quero-receber" inputMode="decimal" placeholder="3.500,00" value={valor} autoFocus
            onChange={(e) => { setValor(e.target.value); setCopiado(false); }} className="campo-grande numero" />
        </div>
        {maquininhas.length > 1 ? (
          <div className="campo">
            <label htmlFor="maquininha">Maquininha</label>
            <select id="maquininha" value={maqId} onChange={(e) => setMaqId(e.target.value)}>
              {maquininhas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </div>
        ) : null}
      </div>
      {r && 'erro' in r ? <p className="erro" role="alert">{r.erro}</p> : null}
      {r && 'linhas' in r ? (
        <>
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead>
                <tr>
                  <th scope="col">Forma</th><th scope="col" className="direita">Cobrar</th><th scope="col" className="direita">Parcela</th>
                  {verLiquido ? <><th scope="col" className="direita">Taxa</th><th scope="col" className="direita">Você recebe</th></> : null}
                </tr>
              </thead>
              <tbody>
                {r.linhas.map((l) => (
                  <tr key={`${l.forma}-${l.parcelas}`}>
                    <td data-rotulo="Forma" className="forte">{l.forma === 'debito' ? 'Débito' : l.parcelas === 1 ? 'Crédito à vista' : `Crédito ${l.parcelas}x`}</td>
                    <td data-rotulo="Cobrar" className="direita numero forte">{formatarReais(l.cobranca.bruto)}</td>
                    <td data-rotulo="Parcela" className="direita numero">{l.parcelas > 1 ? `${l.parcelas}x de ${formatarReais(l.cobranca.valorParcela)}` : '—'}</td>
                    {verLiquido ? (
                      <>
                        <td data-rotulo="Taxa" className="direita numero discreto">{formatarPercentualBps(l.bps)}% · {formatarReais(l.cobranca.taxa)}</td>
                        <td data-rotulo="Você recebe" className="direita numero">{formatarReais(l.cobranca.liquido)}</td>
                      </>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="linha-acao">
            <button type="button" className="botao-neutro botao-pequeno" onClick={() => { void copiar(); }}>Copiar simulação para o cliente</button>
            <span className="ajuda" role="status" aria-live="polite">{copiado ? 'Copiado. Cole na conversa do cliente.' : ''}</span>
          </div>
        </>
      ) : null}
    </section>
  );
}
