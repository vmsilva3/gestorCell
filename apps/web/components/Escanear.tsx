'use client';

import { useEffect, useId, useRef, useState } from 'react';

interface Controles { stop: () => void }

/**
 * Botão de câmera (inventário, Vender e Entrada no celular): abre a câmera de trás e lê um código de
 * barras (ou QR). A biblioteca só é baixada quando a pessoa abre a câmera.
 */
export function Escanear({ aoLer, rotulo = 'Escanear próximo IMEI', classe = 'botao-escanear', descricao }: {
  aoLer: (codigo: string) => void; rotulo?: string; classe?: string;
  /** Para o leitor de tela, quando há um botão destes por linha. */
  descricao?: string;
}) {
  const idTitulo = useId();
  const janela = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const controles = useRef<Controles | null>(null);
  const [temCamera, setTemCamera] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setTemCamera(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
    return () => controles.current?.stop();
  }, []);

  function parar() {
    controles.current?.stop();
    controles.current = null;
  }

  function fechar() {
    parar();
    janela.current?.close();
  }

  async function abrir() {
    setErro(null);
    janela.current?.showModal();
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const leitor = new BrowserMultiFormatReader();
      if (!video.current || !janela.current?.open) return;
      controles.current = await leitor.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current, (resultado, _e, c) => {
        if (!resultado) return;
        c.stop();
        controles.current = null;
        janela.current?.close();
        aoLer(resultado.getText());
      });
      // a pessoa fechou a janela enquanto a câmera abria
      if (!janela.current?.open) parar();
    } catch (e) {
      const nome = e instanceof Error ? e.name : '';
      setErro(nome === 'NotAllowedError'
        ? 'A câmera está bloqueada. Libere a câmera para este site nas permissões do navegador, ou digite o código.'
        : 'Não deu para abrir a câmera. Feche e tente de novo, ou digite o código.');
    }
  }

  if (!temCamera) return null;
  return (
    <>
      <button type="button" className={classe} aria-label={descricao} onClick={abrir}>
        <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M7 12h10" />
        </svg>
        {rotulo}
      </button>
      <dialog ref={janela} className="janela-camera" aria-labelledby={idTitulo} onClose={parar}>
        <h2 id={idTitulo}>Aponte para o código de barras</h2>
        <video ref={video} muted playsInline className="video-camera" />
        {erro ? <p className="erro" role="alert">{erro}</p> : <p className="discreto">O código é lido sozinho. Use o IMEI da etiqueta ou da caixa.</p>}
        <button type="button" className="botao-neutro" onClick={fechar}>Fechar</button>
      </dialog>
    </>
  );
}
