'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { linkDaOsAcao, verSenhaAcao } from '@/lib/os/acoes.ts';
import { GerarLinkNovo } from '@/components/GerarLinkNovo.tsx';

export function VerSenha({ id }: { id: string }) {
  const [senha, setSenha] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, iniciar] = useTransition();
  return (
    <span className="ver-senha">
      {senha ? <strong className="numero" aria-label="Senha do aparelho">{senha}</strong> : (
        <button type="button" className="link-botao" disabled={carregando}
          onClick={() => iniciar(async () => { const r = await verSenhaAcao(id); if (r.senha) setSenha(r.senha); else setErro(r.erro ?? ''); })}>
          Ver senha
        </button>
      )}
      {erro ? <span className="erro">{erro}</span> : null}
    </span>
  );
}

export function BotoesOs({ id, temWhatsapp, podeGerarLink }: { id: string; temWhatsapp: boolean; podeGerarLink: boolean }) {
  const [aviso, setAviso] = useState('');
  const [enviando, iniciar] = useTransition();
  function whatsapp() {
    const janela = window.open('about:blank', '_blank');
    iniciar(async () => {
      const r = await linkDaOsAcao(id);
      if (r.erro || !r.whatsapp) { janela?.close(); setAviso(r.erro ?? 'Não foi possível gerar o link.'); return; }
      if (janela) janela.location.href = r.whatsapp; else window.location.href = r.whatsapp;
      setAviso('Comprovante aberto no WhatsApp.');
    });
  }
  function copiar() {
    iniciar(async () => {
      const r = await linkDaOsAcao(id);
      if (r.erro || !r.link) { setAviso(r.erro ?? 'Não foi possível gerar o link.'); return; }
      try { await navigator.clipboard.writeText(r.link); setAviso('Link de acompanhamento copiado.'); } catch { setAviso(`Link: ${r.link}`); }
    });
  }
  return (
    <div className="botoes-recibo">
      <Link href={`/comprovante/${id}`} className="botao-neutro botao-pequeno">Imprimir comprovante (A4)</Link>
      <Link href={`/comprovante/${id}?formato=80mm`} className="botao-neutro botao-pequeno">Imprimir (80 mm)</Link>
      <button type="button" className="botao-principal botao-pequeno" onClick={whatsapp} disabled={enviando}>{temWhatsapp ? 'Enviar pelo WhatsApp' : 'Mandar no WhatsApp'}</button>
      <button type="button" className="link-botao" onClick={copiar} disabled={enviando}>Copiar link de acompanhamento</button>
      {podeGerarLink ? <GerarLinkNovo tipo="os" id={id} /> : null}
      <p className="ajuda" role="status" aria-live="polite">{aviso}</p>
    </div>
  );
}
