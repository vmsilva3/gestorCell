'use client';

import { useState, useTransition } from 'react';
import { avisarOsProntaAcao } from '@/lib/inicio/acoes.ts';

/** "Avisar cliente": abre o WhatsApp com a mensagem de pronto e o link de acompanhamento. */
export function AvisarOs({ id, texto }: { id: string; texto: string }) {
  const [erro, setErro] = useState('');
  const [enviando, iniciar] = useTransition();
  function avisar() {
    // a aba abre no toque; depois da resposta o navegador bloquearia
    const janela = window.open('about:blank', '_blank');
    iniciar(async () => {
      const r = await avisarOsProntaAcao(id);
      if (r.erro || !r.whatsapp) { janela?.close(); setErro(r.erro ?? 'Não foi possível gerar o link.'); return; }
      setErro('');
      if (janela) janela.location.href = r.whatsapp; else window.location.href = r.whatsapp;
    });
  }
  return (
    <>
      <button type="button" className="botao-pendencia" onClick={avisar} disabled={enviando}>{texto}</button>
      {erro ? <span className="erro" role="alert">{erro}</span> : null}
    </>
  );
}
