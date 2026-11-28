'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { abrirCaixaAcao, movimentarCaixaAcao, type EstadoCaixa } from '@/lib/caixa/acoes.ts';

export function AbrirCaixa() {
  const [estado, acao, enviando] = useActionState<EstadoCaixa, FormData>(abrirCaixaAcao, {});
  return (
    <form action={acao} className="formulario-acao sem-borda">
      <div className="campo">
        <label htmlFor="troco">Dinheiro na gaveta para troco (R$)</label>
        <input id="troco" name="troco" inputMode="decimal" placeholder="0,00" className="numero" />
        <p className="ajuda">Conte as notas e moedas antes de abrir. Pode ser zero.</p>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Abrindo…' : 'Abrir caixa'}</button>
      </div>
    </form>
  );
}

/** Suprimento ou sangria. */
export function MovimentarCaixa() {
  const [estado, acao, enviando] = useActionState<EstadoCaixa, FormData>(movimentarCaixaAcao, {});
  const [tipo, setTipo] = useState<'sangria' | 'suprimento'>('sangria');
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok) form.current?.reset();
  }, [estado.vez, estado.ok]);
  return (
    <form action={acao} ref={form} className="formulario-acao sem-borda">
      <input type="hidden" name="tipo" value={tipo} />
      <div role="radiogroup" aria-label="Tipo de movimento" className="filtros-situacao">
        <button type="button" role="radio" aria-checked={tipo === 'sangria'} className="pilula" onClick={() => setTipo('sangria')}>Sangria (tirar)</button>
        <button type="button" role="radio" aria-checked={tipo === 'suprimento'} className="pilula" onClick={() => setTipo('suprimento')}>Suprimento (pôr)</button>
      </div>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="valor-mov">Valor (R$)</label>
          <input id="valor-mov" name="valor" inputMode="decimal" className="numero" />
        </div>
        <div className="campo">
          <label htmlFor="descricao-mov">{tipo === 'sangria' ? 'Motivo' : 'Descrição (opcional)'}</label>
          <input id="descricao-mov" name="descricao" maxLength={200} placeholder={tipo === 'sangria' ? 'Depósito no banco, pagamento do motoboy…' : 'Moedas para troco…'} />
        </div>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>
          {enviando ? 'Registrando…' : tipo === 'sangria' ? 'Registrar sangria' : 'Registrar suprimento'}
        </button>
      </div>
    </form>
  );
}
