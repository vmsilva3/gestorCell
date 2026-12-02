'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { cancelarOsAcao, type EstadoOs } from '@/lib/os/acoes.ts';

/** Cancelar a OS (aberta por engano, cliente desistiu): motivo obrigatório, não volta atrás. */
export function CancelarOs({ id, numero, bloqueio }: { id: string; numero: string; bloqueio: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoOs, FormData>(cancelarOsAcao, {});
  return (
    <details className="cancelar-os">
      <summary>Cancelar {numero}</summary>
      {bloqueio ? <p className="aviso" role="status">{bloqueio}</p> : (
        <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
          <input type="hidden" name="id" value={id} />
          <p className="ajuda">A OS fica no histórico com o número, marcada como Cancelada, e não muda mais. Para consertar depois, abra uma OS nova.</p>
          <label htmlFor="cancelar-motivo">Motivo do cancelamento</label>
          <input id="cancelar-motivo" name="motivo" maxLength={300} required placeholder="Ex.: aberta em duplicidade" />
          {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
          <div className="linha-acao"><button type="submit" className="botao-perigo botao-pequeno" disabled={enviando}>Cancelar a OS</button></div>
        </Formulario>
      )}
    </details>
  );
}
