'use client';

export const EVENTO_BUSCA = 'gestorcell:abrir-busca';

function Lupa({ tamanho }: { tamanho: number }) {
  return (
    <svg aria-hidden="true" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="var(--texto-3)" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

/** Campo do menu e do Início (protótipo): abre a busca geral. */
export function AbrirBusca({ onde }: { onde: 'menu' | 'inicio' }) {
  return (
    <button type="button" className={`abrir-busca abrir-busca-${onde}`} aria-haspopup="dialog" aria-keyshortcuts="Control+K" aria-label="Busca geral"
      onClick={() => window.dispatchEvent(new Event(EVENTO_BUSCA))}>
      <Lupa tamanho={onde === 'menu' ? 16 : 18} />
      <span>{onde === 'menu' ? 'Buscar IMEI, cliente, venda' : 'Bipe um IMEI ou busque cliente, venda, OS'}</span>
      <kbd>Ctrl K</kbd>
    </button>
  );
}
