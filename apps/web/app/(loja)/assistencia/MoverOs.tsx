'use client';

import { useActionState, useState } from 'react';
import { mudancasOsNaTela, perguntaAntesDeMudarOs, ROTULO_STATUS_OS, type StatusOs } from '@gestorcell/core';
import { Confirmar } from '@/components/Confirmar.tsx';
import { Formulario } from '@/components/Formulario.tsx';
import type { EstadoOs } from '@/lib/os/acoes.ts';
import { mudarOsComAviso } from '@/lib/os/aviso.ts';

/** Mudar a situação pela ficha, com nota opcional. No quadro, ver EtapasOs. Use `key={status}`: a lista recomeça a cada mudança. */
export function MoverOs({ id, status, numero }: { id: string; status: StatusOs; numero: string }) {
  const [estado, acao, enviando] = useActionState<EstadoOs, FormData>((a, d) => mudarOsComAviso(a, d, numero), {});
  const opcoes = mudancasOsNaTela(status);
  const [para, setPara] = useState<StatusOs | undefined>(opcoes[0]);
  if (!para) return null;
  const pergunta = perguntaAntesDeMudarOs(status, para, numero);
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="de" value={status} />
      <label htmlFor={`mover-${id}`}>Mudar situação para</label>
      <select id={`mover-${id}`} name="para" value={para} onChange={(e) => setPara(opcoes.find((s) => s === e.target.value))}>
        {opcoes.map((s) => <option key={s} value={s}>{ROTULO_STATUS_OS[s]}</option>)}
      </select>
      <label htmlFor={`nota-mover-${id}`}>Nota (opcional, vai para o histórico)</label>
      <input id={`nota-mover-${id}`} name="nota" maxLength={1000} />
      {pergunta ? (
        <Confirmar rotulo="Mudar situação" titulo={pergunta.titulo} confirmar={pergunta.confirmar} classeConfirmar="botao-principal" enviando={enviando}><p>{pergunta.texto}</p></Confirmar>
      ) : <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Mudar situação</button>}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </Formulario>
  );
}
