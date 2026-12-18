'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { linkDoReciboAcao } from '@/lib/recibo/acoes.ts';
import { GerarLinkNovo } from '@/components/GerarLinkNovo.tsx';

export function BotoesRecibo({ vendaId, temWhatsapp, podeGerarLink }: { vendaId: string; temWhatsapp: boolean; podeGerarLink: boolean }) {
  const [aviso, setAviso] = useState('');
  const [enviando, iniciar] = useTransition();

  function whatsapp() {
    // abre a janela já no clique (o navegador bloqueia janela aberta depois de uma espera)
    const janela = window.open('about:blank', '_blank');
    iniciar(async () => {
      const r = await linkDoReciboAcao(vendaId);
      if (r.erro || !r.whatsapp) { janela?.close(); setAviso(r.erro ?? 'Não foi possível gerar o link.'); return; }
      if (janela) janela.location.href = r.whatsapp; else window.location.href = r.whatsapp;
      setAviso('Recibo aberto no WhatsApp.');
    });
  }

  function copiar() {
    iniciar(async () => {
      const r = await linkDoReciboAcao(vendaId);
      if (r.erro || !r.link) { setAviso(r.erro ?? 'Não foi possível gerar o link.'); return; }
      try {
        await navigator.clipboard.writeText(r.link);
        setAviso('Link do recibo copiado.');
      } catch {
        setAviso(`Link do recibo: ${r.link}`);
      }
    });
  }

  return (
    <div className="botoes-recibo">
      <Link href={`/recibo/${vendaId}`} className="botao-neutro botao-pequeno">Imprimir recibo (A4)</Link>
      <Link href={`/recibo/${vendaId}?formato=80mm`} className="botao-neutro botao-pequeno">Imprimir (80 mm)</Link>
      <button type="button" className="botao-principal botao-pequeno" onClick={whatsapp} disabled={enviando}>
        {temWhatsapp ? 'Enviar recibo pelo WhatsApp' : 'Mandar recibo no WhatsApp'}
      </button>
      <button type="button" className="link-botao" onClick={copiar} disabled={enviando}>Copiar link do recibo</button>
      {podeGerarLink ? <GerarLinkNovo tipo="recibo" id={vendaId} /> : null}
      <p className="ajuda" role="status" aria-live="polite">{aviso}</p>
    </div>
  );
}
