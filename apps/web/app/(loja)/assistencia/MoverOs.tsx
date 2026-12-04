'use client';

import { useActionState } from 'react';
import { ROTULO_STATUS_OS, TRANSICOES_OS, type StatusOs } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import type { EstadoOs } from '@/lib/os/acoes.ts';
import { mudarOsComAviso } from '@/lib/os/aviso.ts';

/** Mover a OS de coluna (quadro) ou de situação (ficha), com nota opcional na ficha. */
export function MoverOs({ id, status, numero, comNota = false }: { id: string; status: StatusOs; numero: string; comNota?: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoOs, FormData>((a, d) => mudarOsComAviso(a, d, numero), {});
  const opcoes = TRANSICOES_OS[status];
  if (opcoes.length === 0) return null;
  return (
    <Formulario action={acao} estado={estado} limparAoSalvar className={comNota ? 'formulario-acao sem-borda' : 'mover-os'}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="de" value={status} />
      <label htmlFor={`mover-${id}`} className={comNota ? undefined : 'visualmente-oculto'}>{comNota ? 'Mudar situação para' : `Mover ${numero} para`}</label>
      <select id={`mover-${id}`} name="para" defaultValue={opcoes[0]}>
        {opcoes.map((s) => <option key={s} value={s}>{ROTULO_STATUS_OS[s]}</option>)}
      </select>
      {comNota ? (
        <>
          <label htmlFor={`nota-mover-${id}`}>Nota (opcional, vai para o histórico)</label>
          <input id={`nota-mover-${id}`} name="nota" maxLength={1000} />
        </>
      ) : null}
      <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando} aria-label={comNota ? undefined : `Mover ${numero}`}>{comNota ? 'Mudar situação' : 'Mover'}</button>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </Formulario>
  );
}
