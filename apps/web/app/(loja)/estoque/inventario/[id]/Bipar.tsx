'use client';

import { useActionState, useEffect, useRef } from 'react';
import { lerCodigoAcao, type EstadoLeitura } from '@/lib/inventario/acoes.ts';
import { Escanear } from '@/components/Escanear.tsx';

/**
 * Campo único para o leitor de código de barras (que "digita" e aperta
 * Enter), com F2 para voltar ao campo e, no celular, a câmera.
 */
export function Bipar({ id }: { id: string }) {
  const [estado, acao, enviando] = useActionState<EstadoLeitura, FormData>(lerCodigoAcao, {});
  const formulario = useRef<HTMLFormElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const qtd = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enviando && campo.current) {
      campo.current.value = '';
      if (qtd.current) qtd.current.value = '1';
      campo.current.focus();
    }
  }, [estado.vez, enviando]);

  useEffect(() => {
    function f2(e: KeyboardEvent) {
      if (e.key !== 'F2') return;
      e.preventDefault();
      campo.current?.focus();
      campo.current?.select();
    }
    window.addEventListener('keydown', f2);
    return () => window.removeEventListener('keydown', f2);
  }, []);

  function lidoPelaCamera(codigo: string) {
    if (!campo.current) return;
    campo.current.value = codigo;
    formulario.current?.requestSubmit();
  }

  return (
    <form ref={formulario} action={acao} className="formulario-bipar">
      <input type="hidden" name="id" value={id} />
      <div className="inv-celular escanear-celular"><Escanear aoLer={lidoPelaCamera} /></div>
      <div className="campo campo-bipar">
        <label htmlFor="codigo" className="visualmente-oculto">IMEI, número de série ou código do acessório</label>
        <div className="caixa-bipar">
          <span aria-hidden="true" className="icone-barras" />
          <input id="codigo" name="codigo" ref={campo} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
            enterKeyHint="send" placeholder="Bipe o próximo IMEI" />
          <kbd aria-hidden="true" className="atalho-f2">F2</kbd>
        </div>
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
