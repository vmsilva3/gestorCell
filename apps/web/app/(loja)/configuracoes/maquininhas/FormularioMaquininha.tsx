'use client';

import { useActionState, useState } from 'react';
import { formatarPercentualBps } from '@gestorcell/core';
import { salvarMaquininhaAcao, type EstadoMaquininha } from '@/lib/maquininhas/acoes.ts';
import { MAX_PARCELAS } from '@/lib/maquininhas/regras.ts';

interface Inicial {
  id: string;
  nome: string;
  debitoBps: number;
  creditoBps: number[];
  prazoDebitoDias: number;
  prazoCreditoDias: number;
}

/** Cadastro e edição de maquininha. `prefixo` deixa os ids únicos quando há vários formulários na página. */
export function FormularioMaquininha({ inicial, prefixo }: { inicial?: Inicial; prefixo: string }) {
  const [estado, acao, enviando] = useActionState<EstadoMaquininha, FormData>(salvarMaquininhaAcao, {});
  const [parcelas, setParcelas] = useState(inicial?.creditoBps.length ?? 12);
  const e = estado.erros ?? {};
  const id = (c: string) => `${prefixo}-${c}`;
  // depois de erro, os campos voltam com o que foi digitado (o bloco é remontado a cada resposta)
  const v = estado.ok ? undefined : estado.valores;
  const dv = (campo: string, padrao: string | number | undefined) => v?.[campo] ?? (padrao === undefined ? '' : String(padrao));
  return (
    <form action={acao} className="formulario-maquininha" noValidate>
      {inicial ? <input type="hidden" name="id" value={inicial.id} /> : null}
      <div key={estado.vez ?? 0} className="formulario-maquininha-campos">
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor={id('nome')}>Nome</label>
          <input id={id('nome')} name="nome" defaultValue={dv('nome', inicial?.nome)} maxLength={60} placeholder="Azul, Stone, PagSeguro…" aria-invalid={e.nome ? true : undefined} />
          {e.nome ? <p className="erro">{e.nome}</p> : null}
        </div>
        <div className="campo">
          <label htmlFor={id('debito')}>Taxa do débito (%)</label>
          <input id={id('debito')} name="debito" inputMode="decimal" placeholder="1,99" defaultValue={dv('debito', inicial ? formatarPercentualBps(inicial.debitoBps) : '')} aria-invalid={e.debito ? true : undefined} />
          {e.debito ? <p className="erro">{e.debito}</p> : null}
        </div>
        <div className="campo">
          <label htmlFor={id('parcelas')}>Parcela até</label>
          {/* não controlado: o React 19 limpa o form a cada envio, e um select controlado voltava para 1x
              (com as caixas das parcelas ainda na tela); com defaultValue a limpeza volta para o valor certo */}
          <select id={id('parcelas')} name="parcelas" defaultValue={parcelas} onChange={(ev) => setParcelas(Number(ev.target.value))}>
            {Array.from({ length: MAX_PARCELAS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}x</option>)}
          </select>
          {e.parcelas ? <p className="erro">{e.parcelas}</p> : null}
        </div>
        <div className="campo">
          <label htmlFor={id('prazoDebito')}>Débito cai em (dias)</label>
          <input id={id('prazoDebito')} name="prazoDebito" inputMode="numeric" defaultValue={dv('prazoDebito', inicial?.prazoDebitoDias ?? 1)} aria-invalid={e.prazoDebito ? true : undefined} />
          {e.prazoDebito ? <p className="erro">{e.prazoDebito}</p> : null}
        </div>
        <div className="campo">
          <label htmlFor={id('prazoCredito')}>Crédito cai em (dias)</label>
          <input id={id('prazoCredito')} name="prazoCredito" inputMode="numeric" defaultValue={dv('prazoCredito', inicial?.prazoCreditoDias ?? 30)} aria-invalid={e.prazoCredito ? true : undefined} />
          {e.prazoCredito ? <p className="erro">{e.prazoCredito}</p> : null}
        </div>
      </div>
      <fieldset className="campo">
        <legend>Taxa do crédito por parcela (%)</legend>
        <div className="grade-parcelas">
          {Array.from({ length: parcelas }, (_, i) => (
            <div className="campo" key={i}>
              <label htmlFor={id(`credito_${i + 1}`)}>{i === 0 ? 'À vista' : `${i + 1}x`}</label>
              <input id={id(`credito_${i + 1}`)} name={`credito_${i + 1}`} inputMode="decimal"
                defaultValue={dv(`credito_${i + 1}`, inicial?.creditoBps[i] !== undefined ? formatarPercentualBps(inicial.creditoBps[i]!) : '')}
                aria-invalid={e.credito?.[i] ? true : undefined} />
              {e.credito?.[i] ? <p className="erro">{e.credito[i]}</p> : null}
            </div>
          ))}
        </div>
      </fieldset>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : inicial ? 'Salvar alterações' : 'Cadastrar maquininha'}</button>
      </div>
    </form>
  );
}
