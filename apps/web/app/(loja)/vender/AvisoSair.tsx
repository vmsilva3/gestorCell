'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { mostrarAviso } from '@/components/AvisoFeito.tsx';
import { destinoDaSaida, EVENTO_SAIDA } from '@/lib/navegacao/saida.ts';

/** Para onde a pessoa ia: um endereço do sistema ou o "voltar" do navegador. */
type Destino = { href: string } | 'voltar';

interface Props {
  /** Há itens ou mudanças que se perdem ao sair. */
  ativo: boolean;
  /** Venda retomada (espera, orçamento ou guardada no aparelho): só as mudanças se perdem. */
  retomada: boolean;
  /** Guarda a venda e devolve o erro, se houver. null: aqui não dá para guardar. */
  guardar: (() => Promise<string | null>) | null;
}

/**
 * Aviso ao sair do Vender com a venda pela metade: menu, links, busca geral e
 * o "voltar" abrem a janela; fechar ou recarregar a página usa o aviso do
 * próprio navegador (o texto dele não pode ser mudado).
 */
export function AvisoSair({ ativo, retomada, guardar }: Props) {
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const [destino, setDestino] = useState<Destino | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [erro, setErro] = useState('');
  const liberado = useRef(false);
  /** Entrada a mais no histórico, para o "voltar" passar por aqui antes de sair. */
  const extra = useRef(false);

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
    const porExtra = () => { window.history.pushState(window.history.state, '', window.location.href); extra.current = true; };
    if (!extra.current) porExtra();
    const perguntar = (d: Destino) => { setErro(''); setDestino(d); };

    function fecharPagina(e: BeforeUnloadEvent) { if (!liberado.current) e.preventDefault(); }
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
    window.addEventListener('beforeunload', fecharPagina);
    window.addEventListener('click', clique, true);
    window.addEventListener(EVENTO_SAIDA, saida);
    window.addEventListener('popstate', voltar);
    return () => {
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
    // o Vender foi a primeira tela da aba: não há para onde voltar
    const aqui = window.location.pathname;
    window.setTimeout(() => { if (window.location.pathname === aqui) router.replace('/'); }, 600);
  }

  async function guardarESair(d: Destino) {
    if (!guardar) return;
    setErro('');
    setGuardando(true);
    try {
      const e = await guardar();
      if (e) { setErro(e); return; }
      sair(d);
      mostrarAviso({ mensagem: 'Venda guardada. Retome no Vender quando o cliente voltar.' });
    } catch {
      setErro('Não deu para guardar agora. Confira a internet e tente de novo.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <dialog ref={dialogo} className="janela-confirmar" role="alertdialog" aria-labelledby="t-sair-venda" aria-describedby="d-sair-venda"
      onCancel={(e) => { if (guardando) e.preventDefault(); }} onClose={() => { if (!dialogo.current?.open) setDestino(null); }}>
      {destino ? (
        <>
          <p id="t-sair-venda" className="janela-confirmar-titulo">Sair sem terminar a venda?</p>
          <div id="d-sair-venda" className="janela-confirmar-texto">
            <p>
              {retomada ? 'O que você mudou nesta venda se perde se sair agora.' : 'Os itens desta venda se perdem se você sair agora.'}
              {guardar ? ' Guarde para retomar depois em Vendas em espera.' : ''}
            </p>
            {erro ? <p className="erro" role="alert">{erro}</p> : null}
          </div>
          <div className="janela-confirmar-botoes">
            <button type="button" className="botao-perigo" disabled={guardando} onClick={() => sair(destino)}>Sair sem guardar</button>
            {guardar ? <button type="button" className="botao-neutro" disabled={guardando} onClick={() => { void guardarESair(destino); }}>{guardando ? 'Guardando…' : 'Guardar e sair'}</button> : null}
            <button type="button" className="botao-principal" autoFocus disabled={guardando} onClick={fechar}>Continuar vendendo</button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
