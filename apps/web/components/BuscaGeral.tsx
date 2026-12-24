'use client';

import { useEffect, useRef, useState, type KeyboardEvent as TeclaReact } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { pedirSaida } from '@/lib/navegacao/saida.ts';
import { EVENTO_BUSCA } from './AbrirBusca.tsx';
import { EtiquetaImei } from './EtiquetaImei.tsx';
import type { GrupoBusca, ItemBusca } from '@/lib/busca/regras.ts';

interface Acoes { vender: boolean; entrada: boolean }
interface Grupo { titulo: string; itens: (ItemBusca & { tecla?: string })[] }

/** O leitor digita muito rápido e sem campo nenhum com foco; a pessoa, não. */
const RITMO_LEITOR_MS = 60;
/** Telas que já têm o próprio campo de bipar. */
const TELAS_COM_BIPE = ['/vender', '/estoque/inventario', '/estoque/entrada'];

function digitando(): boolean {
  const e = document.activeElement;
  return e instanceof HTMLElement && (e.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName));
}

/** Busca geral (protótipo: Busca): Ctrl K, campo do menu, campo do Início ou bipe de IMEI. */
export function BuscaGeral({ acoes }: { acoes: Acoes }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const abrirAoChegar = useRef(false);
  const [texto, setTexto] = useState('');
  const [resposta, setResposta] = useState<{ texto: string; grupos: GrupoBusca[]; erro: boolean }>({ texto: '', grupos: [], erro: false });
  /** -1: nada marcado (busca sem resultado: Enter não abre uma ação sem querer). */
  const [marcado, setMarcado] = useState(0);
  /** O "close" chega atrasado: se já reabriu, continua aberta (por isso o onClose olha o dialog). */
  const [aberta, setAberta] = useState(false);
  const router = useRouter();
  const caminho = usePathname();

  const limpo = texto.trim();
  const chegou = resposta.texto === limpo;
  const grupos: Grupo[] = [
    ...(limpo ? resposta.grupos : []),
    { titulo: 'Ações', itens: [
      ...(acoes.vender ? [{ chave: 'acao-vender', href: '/vender', titulo: 'Nova venda', detalhe: 'Abrir o PDV', tecla: 'F2' }] : []),
      ...(acoes.entrada ? [{ chave: 'acao-entrada', href: '/estoque/entrada', titulo: 'Entrada de aparelhos', detalhe: 'Cadastrar aparelhos que chegaram' }] : []),
    ] },
  ].filter((g) => g.itens.length > 0);
  const lista = grupos.flatMap((g) => g.itens);
  const atual = marcado < 0 ? undefined : lista[Math.min(marcado, lista.length - 1)];

  function abrir(inicial = '') {
    const d = dialogo.current;
    if (!d) return;
    if (!d.open) {
      if (document.querySelector('dialog[open]')) return; // outra janela na frente
      d.showModal();
    }
    setAberta(true);
    setTexto(inicial);
    setMarcado(0);
    abrirAoChegar.current = false;
    campo.current?.focus();
  }
  function fechar() { abrirAoChegar.current = false; dialogo.current?.close(); }
  function ir(href: string) { fechar(); if (pedirSaida(href)) router.push(href); }

  // fecha ao trocar de tela
  useEffect(() => { dialogo.current?.close(); }, [caminho]);

  // procura enquanto digita
  useEffect(() => {
    if (!limpo) { setResposta({ texto: '', grupos: [], erro: false }); setMarcado(0); return; }
    const parar = new AbortController();
    const espera = setTimeout(() => {
      fetch('/api/busca', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto: limpo }), signal: parar.signal })
        .then(async (r) => {
          if (!r.ok || r.redirected) throw new Error(String(r.status));
          const { grupos: g } = (await r.json()) as { grupos: GrupoBusca[] };
          setResposta({ texto: limpo, grupos: g, erro: false });
          setMarcado(g.length ? 0 : -1);
          // bipou e o leitor já mandou Enter antes da resposta
          if (abrirAoChegar.current) { const primeiro = g[0]?.itens[0]; abrirAoChegar.current = false; if (primeiro) ir(primeiro.href); }
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          abrirAoChegar.current = false;
          setResposta({ texto: limpo, grupos: [], erro: true });
          setMarcado(-1);
        });
    }, 180);
    return () => { clearTimeout(espera); parar.abort(); };
  }, [limpo]);

  // teclas em qualquer tela: Ctrl K, F2 e bipe
  useEffect(() => {
    let bipe = '';
    let ultimo = 0;
    let fimDoBipe: ReturnType<typeof setTimeout> | undefined;
    function tecla(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dialogo.current?.open) fechar(); else abrir();
        return;
      }
      const nossa = dialogo.current?.open ?? false;
      if (e.key === 'F2' && acoes.vender && (nossa || (!digitando() && !document.querySelector('dialog[open]')))) {
        e.preventDefault();
        if (caminho === '/vender') fechar(); else ir('/vender');
        return;
      }
      if (nossa || digitando() || e.ctrlKey || e.metaKey || e.altKey || TELAS_COM_BIPE.some((t) => caminho === t || caminho.startsWith(`${t}/`))) return;
      const agora = performance.now();
      if (/^\d$/.test(e.key)) {
        bipe = agora - ultimo <= RITMO_LEITOR_MS ? bipe + e.key : e.key;
        ultimo = agora;
        clearTimeout(fimDoBipe);
        fimDoBipe = setTimeout(() => { if (bipe.length >= 14) abrir(bipe); bipe = ''; }, RITMO_LEITOR_MS * 3);
      } else if (e.key === 'Enter' && bipe.length >= 14) {
        e.preventDefault(); // não aciona o botão que estiver com foco
        clearTimeout(fimDoBipe);
        abrir(bipe);
        abrirAoChegar.current = true;
        bipe = '';
      }
    }
    const pedir = () => abrir();
    window.addEventListener('keydown', tecla);
    window.addEventListener(EVENTO_BUSCA, pedir);
    return () => { clearTimeout(fimDoBipe); window.removeEventListener('keydown', tecla); window.removeEventListener(EVENTO_BUSCA, pedir); };
  }, [caminho, acoes.vender]);

  function navegar(e: TeclaReact<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!lista.length) return;
      const de = Math.min(marcado, lista.length - 1);
      const n = e.key === 'ArrowDown' ? (de + 1) % lista.length : de <= 0 ? lista.length - 1 : de - 1;
      setMarcado(n);
      document.getElementById(`busca-${lista[n]!.chave}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (limpo && !chegou) { abrirAoChegar.current = true; return; }
      if (atual) ir(atual.href);
    }
  }

  return (
    <dialog ref={dialogo} className="busca-geral" aria-label="Busca" onClose={() => setAberta(dialogo.current?.open ?? false)} onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="busca-caixa">
        <div className="busca-topo">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--texto-3)" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input ref={campo} type="text" value={texto} onChange={(e) => { abrirAoChegar.current = false; setTexto(e.target.value); }} onKeyDown={navegar}
            placeholder="Bipe um IMEI ou busque cliente, venda, OS" aria-label="Texto da busca geral" maxLength={80} enterKeyHint="search"
            autoComplete="off" spellCheck={false} role="combobox" aria-expanded="true" aria-controls="busca-resultados" aria-activedescendant={atual ? `busca-${atual.chave}` : undefined} />
          <button type="button" className="busca-esc" aria-label="Fechar busca" onClick={fechar}>Esc</button>
        </div>
        <div className="busca-resultados" id="busca-resultados" role="listbox" aria-label="Resultados">
          {limpo && chegou && resposta.grupos.length === 0 ? (
            <p className="busca-vazio" role="status">{resposta.erro ? 'Não deu para buscar agora. Confira a internet e tente de novo.' : limpo.length < 2 && !/\d/.test(limpo) ? 'Digite pelo menos 2 letras.' : `Nada encontrado para “${limpo}”.`}</p>
          ) : null}
          {aberta ? grupos.map((g) => (
            <div key={g.titulo} className="busca-grupo" role="group" aria-label={g.titulo}>
              <span className="busca-grupo-titulo" aria-hidden="true">{g.titulo}</span>
              {g.itens.map((i) => (
                <Link key={i.chave} id={`busca-${i.chave}`} href={i.href} prefetch={false} role="option" aria-selected={i === atual} className="busca-item"
                  onMouseMove={() => setMarcado(lista.indexOf(i))} onClick={fechar}>
                  <span className="busca-item-textos"><strong>{i.titulo}</strong><span>{i.detalhe}</span></span>
                  {i.imei || i.serial ? <EtiquetaImei imei={i.imei ?? null} serial={i.serial ?? null} /> : null}
                  {i.tecla ? <kbd>{i.tecla}</kbd> : null}
                </Link>
              ))}
            </div>
          )) : null}
        </div>
        <div className="busca-rodape"><span>↑ ↓ para navegar</span><span>Enter para abrir</span><span>Bipe um IMEI a qualquer momento</span></div>
      </div>
    </dialog>
  );
}
