'use client';

import { useActionState, useEffect, useRef } from 'react';
import { lerCodigoAcao, type EstadoLeitura } from '@/lib/inventario/acoes.ts';

/** Campo único para o leitor de código de barras (que "digita" e aperta Enter). */
export function Bipar({ id }: { id: string }) {
  const [estado, acao, enviando] = useActionState<EstadoLeitura, FormData>(lerCodigoAcao, {});
  const campo = useRef<HTMLInputElement>(null);
  const qtd = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enviando && campo.current) {
      campo.current.value = '';
      if (qtd.current) qtd.current.value = '1';
      campo.current.focus();
    }
  }, [estado.vez, enviando]);

  return (
    <form action={acao} className="formulario-bipar">
      <input type="hidden" name="id" value={id} />
      <div className="campo campo-bipar">
        <label htmlFor="codigo">IMEI, número de série ou código do acessório</label>
        <input id="codigo" name="codigo" ref={campo} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
          enterKeyHint="send" placeholder="Bipe ou digite e aperte Enter" />
      </div>
      <div className="campo campo-qtd-bipar">
        <label htmlFor="quantidade">Qtd. (acessório)</label>
        <input id="quantidade" name="quantidade" ref={qtd} defaultValue="1" inputMode="numeric" />
      </div>
      <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>Registrar</button>
      <p className={estado.texto ? (estado.ok ? 'retorno-bipe ok' : 'retorno-bipe alerta') : 'retorno-bipe'} role="status" aria-live="polite">
        {estado.texto ?? 'Aguardando a primeira leitura.'}
      </p>
    </form>
  );
}
