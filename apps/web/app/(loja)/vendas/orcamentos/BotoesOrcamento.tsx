'use client';

import { useActionState, useState, useTransition } from 'react';
import Link from 'next/link';
import { Formulario } from '@/components/Formulario.tsx';
import { GerarLinkNovo } from '@/components/GerarLinkNovo.tsx';
import { cancelarOrcamentoAcao, linkDoOrcamentoAcao, type EstadoCancelarOrcamento } from '@/lib/orcamentos/acoes.ts';

export function BotoesOrcamento({ id, numero, podeVender }: { id: string; numero: string; podeVender: boolean }) {
  const [aviso, setAviso] = useState('');
  const [enviando, iniciar] = useTransition();
  const [cancelar, acaoCancelar, cancelando] = useActionState<EstadoCancelarOrcamento, FormData>(cancelarOrcamentoAcao, {});

  function whatsapp() {
    // abre a janela já no clique (o navegador bloqueia janela aberta depois de uma espera)
    const janela = window.open('about:blank', '_blank');
    iniciar(async () => {
      const r = await linkDoOrcamentoAcao(id);
      if (r.erro || !r.whatsapp) { janela?.close(); setAviso(r.erro ?? 'Não foi possível gerar o link.'); return; }
      if (janela) janela.location.href = r.whatsapp; else window.location.href = r.whatsapp;
      setAviso('Orçamento aberto no WhatsApp.');
    });
  }

  function copiar() {
    iniciar(async () => {
      const r = await linkDoOrcamentoAcao(id);
      if (r.erro || !r.link) { setAviso(r.erro ?? 'Não foi possível gerar o link.'); return; }
      try {
        await navigator.clipboard.writeText(r.link);
        setAviso('Link do orçamento copiado.');
      } catch {
        setAviso(`Link do orçamento: ${r.link}`);
      }
    });
  }

  return (
    <div className="botoes-recibo">
      <button type="button" className="botao-neutro botao-pequeno" onClick={whatsapp} disabled={enviando}>Enviar no WhatsApp</button>
      {podeVender ? <Link href={`/vender?orcamento=${id}`} className="botao-principal botao-pequeno" aria-label={`Virar venda ${numero}`}>Virar venda</Link> : null}
      <button type="button" className="link-botao" onClick={copiar} disabled={enviando} aria-label={`Copiar link do ${numero}`}>Copiar link</button>
      {podeVender ? <GerarLinkNovo tipo="orcamento" id={id} /> : null}
      {podeVender ? (
        <Formulario action={acaoCancelar} estado={cancelar}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" className="link-botao link-perigo" disabled={cancelando} aria-label={`Cancelar ${numero}`}>Cancelar</button>
        </Formulario>
      ) : null}
      {cancelar.erro ? <p className="erro" role="alert">{cancelar.erro}</p> : null}
      <p className="ajuda" role="status" aria-live="polite">{aviso}</p>
    </div>
  );
}
