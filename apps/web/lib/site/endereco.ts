/**
 * Endereço oficial do site para o Google (canônico, sitemap e compartilhar).
 * Fixo de propósito: o site também abre por www e givtec.vercel.app, e todos
 * precisam apontar para um só. A página de venda (public/site/index.html)
 * repete este endereço; o teste buscadores.test.ts confere.
 */
export const ENDERECO_SITE = 'https://givtec.com.br';

/** Páginas que queremos no Google. O resto é tela da loja ou link de cliente. */
export const PAGINAS_NO_GOOGLE = ['/', '/termos', '/privacidade'] as const;

export function enderecoCompleto(caminho: string): string {
  return `${ENDERECO_SITE}${caminho}`;
}
