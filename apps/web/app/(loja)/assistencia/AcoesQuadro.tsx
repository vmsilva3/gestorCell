'use client';

import { useState, useTransition } from 'react';
import { linkDaOsAcao } from '@/lib/os/acoes.ts';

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
