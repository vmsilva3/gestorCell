import type { MetadataRoute } from 'next';

// Permite instalar o GestorCell na tela inicial do celular (PWA). Os dados
// continuam só no servidor; não há cache offline de telas com dados da loja.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'GestorCell',
    short_name: 'GestorCell',
    description: 'Gestão para lojas de celular: estoque por IMEI, vendas, assistência e financeiro.',
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#EEF1F0',
    theme_color: '#EEF1F0',
    icons: [
      { src: '/icones/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icones/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icones/512-mascara', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
