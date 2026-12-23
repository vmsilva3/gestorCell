'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { destinoDaSaida, EVENTO_SAIDA } from '@/lib/navegacao/saida.ts';

/** Para onde a pessoa ia: um endereço do sistema ou o "voltar" do navegador. */
type Destino = { href: string } | 'voltar';

interface Props {
  /** Há entrada pela metade na tela. */
  ativo: boolean;
  /** Guarda na hora o que acabou de ser digitado. false: este navegador não guardou. */
  guardar: () => boolean;
  /** Compra de cliente com CPF digitado: ele não fica no rascunho. */
  perdeCpf: boolean;
}

/** Marca no histórico a entrada a mais, para reconhecê-la depois de recarregar. */
const MARCA = 'givtecEntradaAMais';

/**
 * Aviso ao sair da Entrada pela metade: menu, links, busca geral e o "voltar"
 * abrem a janela; fechar ou recarregar usa o aviso do próprio navegador. É o
 * mesmo jeito do Vender (vender/AvisoSair.tsx), mas aqui o rascunho já fica.
 */
export function AvisoSairEntrada({ ativo, guardar, perdeCpf }: Props) {
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const [destino, setDestino] = useState<Destino | null>(null);
  const [guardado, setGuardado] = useState(true);
  const liberado = useRef(false);
  /** Entrada a mais no histórico, para o "voltar" passar por aqui antes de sair. */
  const extra = useRef(false);
  const guardarAgora = useRef(guardar);
  useEffect(() => { guardarAgora.current = guardar; });

  // recarregou em cima da entrada a mais: ela já existe
  useEffect(() => { if (window.history.state?.[MARCA]) extra.current = true; }, []);

  // "voltar" sem nada a perder: a entrada a mais já foi embora
  useEffect(() => {
    if (ativo) return;
    const saiu = (e: PopStateEvent) => { if (e.state) extra.current = false; };
    window.addEventListener('popstate', saiu);
    return () => window.removeEventListener('popstate', saiu);
  }, [ativo]);

  useEffect(() => {
    if (!ativo) return;
    // com o estado do Next, para ele não recarregar a página ao passar por ela
    const porExtra = () => { window.history.pushState({ ...window.history.state, [MARCA]: true }, '', window.location.href); extra.current = true; };
    if (!extra.current) porExtra();
    const perguntar = (d: Destino) => { setGuardado(guardarAgora.current()); setDestino(d); };

    function fecharPagina(e: BeforeUnloadEvent) {
      if (liberado.current) return;
      guardarAgora.current();
      e.preventDefault();
    }
    function clique(e: MouseEvent) {
      if (liberado.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const href = destinoDaSaida(a.href, window.location.href);
      if (!href) return;
      e.preventDefault();
      e.stopPropagation(); // antes do Link do Next
      perguntar({ href });
    }
    function saida(e: Event) {
      if (liberado.current) return;
      const href = destinoDaSaida((e as CustomEvent<string>).detail, window.location.href);
      if (!href) return;
      e.preventDefault();
      perguntar({ href });
    }
    function voltar(e: PopStateEvent) {
      if (liberado.current || !extra.current || !e.state) return; // sem estado: link para um # da própria página
      porExtra();
      perguntar('voltar');
    }
    // celular: trocar de aplicativo pode fechar a página sem avisar
    function escondeu() { if (document.visibilityState === 'hidden') guardarAgora.current(); }
    document.addEventListener('visibilitychange', escondeu);
    window.addEventListener('beforeunload', fecharPagina);
    window.addEventListener('click', clique, true);
    window.addEventListener(EVENTO_SAIDA, saida);
    window.addEventListener('popstate', voltar);
    return () => {
      document.removeEventListener('visibilitychange', escondeu);
      window.removeEventListener('beforeunload', fecharPagina);
      window.removeEventListener('click', clique, true);
      window.removeEventListener(EVENTO_SAIDA, saida);
      window.removeEventListener('popstate', voltar);
    };
  }, [ativo]);

  useEffect(() => {
    const d = dialogo.current;
    if (destino && d && !d.open) d.showModal();
  }, [destino]);

  // limpa na hora: o evento "close" chega depois e apagaria uma pergunta nova
  function fechar() { dialogo.current?.close(); setDestino(null); }

  function sair(d: Destino) {
    liberado.current = true;
    fechar();
    if (d !== 'voltar') { router.replace(d.href); return; } // no lugar da entrada a mais do histórico
    window.history.go(-2);
    // a Entrada foi a primeira tela da aba: não há para onde voltar
    const aqui = window.location.pathname;
    window.setTimeout(() => { if (window.location.pathname === aqui) router.replace('/estoque'); }, 600);
  }

  return (
    <dialog ref={dialogo} className="janela-confirmar" role="alertdialog" aria-labelledby="t-sair-entrada" aria-describedby="d-sair-entrada"
      onClose={() => { if (!dialogo.current?.open) setDestino(null); }}>
      {destino ? (
        <>
          <p id="t-sair-entrada" className="janela-confirmar-titulo">Sair sem salvar a entrada?</p>
          <div id="d-sair-entrada" className="janela-confirmar-texto">
            <p>
              {guardado
                ? `Os aparelhos ainda não entraram no estoque. O rascunho fica neste aparelho para você continuar depois${perdeCpf ? ', menos o CPF do cliente' : ''}.`
                : 'Os aparelhos ainda não entraram no estoque, e este navegador não conseguiu guardar o rascunho. O que você digitou se perde.'}
            </p>
          </div>
          <div className="janela-confirmar-botoes">
            <button type="button" className={guardado ? 'botao-neutro' : 'botao-perigo'} onClick={() => sair(destino)}>{guardado ? 'Sair e continuar depois' : 'Sair e perder'}</button>
            <button type="button" className="botao-principal" autoFocus onClick={fechar}>Continuar a entrada</button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
