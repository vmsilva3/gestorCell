// Saída de uma tela com trabalho não guardado (hoje, só o Vender): quem navega
// por código pergunta antes com pedirSaida; a tela segura e mostra a janela.

export const EVENTO_SAIDA = 'givtec:saida';

/** Pede para sair da tela atual. false: a tela segurou e vai perguntar para a pessoa. */
export function pedirSaida(href: string): boolean {
  return window.dispatchEvent(new CustomEvent<string>(EVENTO_SAIDA, { detail: href, cancelable: true }));
}

/**
 * O destino dentro do sistema quando abrir este endereço troca de tela.
 * null: fica na mesma tela (mesmo caminho e busca, só muda o #) ou vai para
 * outro site, que é com o aviso do próprio navegador.
 */
export function destinoDaSaida(href: string, atual: string): string | null {
  let para: URL;
  const de = new URL(atual);
  try { para = new URL(href, de); } catch { return null; }
  if (para.origin !== de.origin) return null;
  if (para.pathname === de.pathname && para.search === de.search) return null;
  return `${para.pathname}${para.search}${para.hash}`;
}
