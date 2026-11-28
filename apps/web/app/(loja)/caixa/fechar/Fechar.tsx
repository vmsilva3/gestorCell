'use client';

import { useActionState, useMemo, useState } from 'react';
import {
  conferirFechamento, ErroDominio, FORMAS_PAGAMENTO, formatarReais, lerReais, ROTULO_FORMA,
  type FormaPagamento, type PorForma,
} from '@gestorcell/core';
import { fecharCaixaAcao, type EstadoCaixa } from '@/lib/caixa/acoes.ts';

/** Contado por forma, com a diferença ao vivo (conta do core). O servidor recalcula o esperado ao fechar. */
export function Fechar({ id, esperado }: { id: string; esperado: PorForma }) {
  const [estado, acao, enviando] = useActionState<EstadoCaixa, FormData>(fecharCaixaAcao, {});
  // dinheiro sempre se conta; as outras formas só quando tiveram movimento
  const formas = FORMAS_PAGAMENTO.filter((f) => f === 'dinheiro' || esperado[f] !== 0);
  const [texto, setTexto] = useState<Partial<Record<FormaPagamento, string>>>({});
  const [motivo, setMotivo] = useState('');

  const conf = useMemo(() => {
    const contado: Partial<PorForma> = {};
    for (const f of formas) {
      const t = texto[f]?.trim();
      if (!t) return null;
      try {
        contado[f] = lerReais(t);
      } catch (e) {
        if (e instanceof ErroDominio) return null;
        throw e;
      }
    }
    try {
      return conferirFechamento(esperado, contado);
    } catch {
      return null;
    }
  }, [texto, esperado, formas]);

  return (
    <form action={acao} className="formulario-acao sem-borda" noValidate>
      <input type="hidden" name="id" value={id} />
      <div className="tabela-rolavel">
        <table className="tabela">
          <thead><tr><th scope="col">Forma</th><th scope="col" className="direita">Esperado</th><th scope="col">Contado</th><th scope="col" className="direita">Diferença</th></tr></thead>
          <tbody>
            {formas.map((f) => {
              const d = conf?.diferenca[f];
              return (
                <tr key={f}>
                  <th scope="row" data-rotulo="Forma">{ROTULO_FORMA[f]}</th>
                  <td data-rotulo="Esperado" className="direita numero">{formatarReais(esperado[f])}</td>
                  <td data-rotulo="Contado">
                    <label htmlFor={`contado-${f}`} className="visualmente-oculto">Contado em {ROTULO_FORMA[f]} (R$)</label>
                    <input id={`contado-${f}`} name={`contado_${f}`} inputMode="decimal" className="numero campo-tabela"
                      value={texto[f] ?? ''} onChange={(e) => setTexto((x) => ({ ...x, [f]: e.target.value }))} />
                  </td>
                  <td data-rotulo="Diferença" className={d ? 'direita numero texto-alerta forte' : 'direita numero'}>
                    {d === undefined ? '—' : d === 0 ? 'Confere' : `${d > 0 ? '+' : ''}${formatarReais(d)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {conf?.precisaMotivo ? (
        <div className="campo">
          <label htmlFor="motivo">O que aconteceu com a diferença de {formatarReais(conf.total)}?</label>
          <input id="motivo" name="motivo" maxLength={500} placeholder="Troco dado a mais, venda não registrada…" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </div>
      ) : <input type="hidden" name="motivo" value="" />}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando || !conf}>{enviando ? 'Fechando…' : 'Fechar caixa'}</button>
      </div>
      <p className="ajuda">Depois de fechado, o caixa não muda mais. Para vender de novo, abra outro.</p>
    </form>
  );
}
