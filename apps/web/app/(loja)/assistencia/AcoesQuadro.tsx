'use client';

import { useActionState, useState, useTransition } from 'react';
import type { StatusOs } from '@gestorcell/core';
import { linkDaOsAcao, type EstadoOs } from '@/lib/os/acoes.ts';
import { mudarOsComAviso } from '@/lib/os/aviso.ts';

/** Botão principal do painel: avança a OS quando não falta nada (peça chegou, reparo pronto). */
export function AvancarOs({ id, de, para, rotulo, numero }: { id: string; de: StatusOs; para: StatusOs; rotulo: string; numero: string }) {
  const [estado, acao, enviando] = useActionState<EstadoOs, FormData>((a, d) => mudarOsComAviso(a, d, numero), {});
  return (
    <form action={acao} className="avancar-os">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="de" value={de} />
      <input type="hidden" name="para" value={para} />
      <button type="submit" className="botao-principal botao-pequeno" disabled={enviando} aria-label={`${rotulo} (${numero})`}>{enviando ? 'Salvando…' : rotulo}</button>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </form>
  );
}

/** Manda ao cliente o link de acompanhamento (comprovante, orçamento e andamento). */
export function WhatsappOs({ id }: { id: string }) {
  const [aviso, setAviso] = useState('');
  const [enviando, iniciar] = useTransition();
  function enviar() {
    const janela = window.open('about:blank', '_blank');
    iniciar(async () => {
      const r = await linkDaOsAcao(id);
      if (r.erro || !r.whatsapp) { janela?.close(); setAviso(r.erro ?? 'Não foi possível gerar o link.'); return; }
      if (janela) janela.location.href = r.whatsapp; else window.location.href = r.whatsapp;
      setAviso('Link aberto no WhatsApp.');
    });
  }
  return (
    <>
      <button type="button" className="botao-neutro botao-pequeno" onClick={enviar} disabled={enviando}>Enviar no WhatsApp</button>
      {aviso ? <p className="ajuda" role="status">{aviso}</p> : null}
    </>
  );
}
