import type { NextConfig } from 'next';

// Proteções do navegador em todas as respostas: o site não abre dentro de
// outro, não adivinha o tipo de arquivo, não conta o endereço completo a
// terceiros e só usa a câmera (leitura de IMEI) no próprio site.
const CABECALHOS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
];

const config: NextConfig = {
  // O core é publicado como TypeScript puro (sem build); o Next o transpila.
  transpilePackages: ['@gestorcell/core'],
  poweredByHeader: false,
  reactStrictMode: true,
  headers: async () => [{ source: '/:path*', headers: CABECALHOS }],
  // fotos do aparelho chegam por ação do servidor (já reduzidas no navegador; o servidor aceita até 4 MB)
  experimental: { serverActions: { bodySizeLimit: '4.5mb' } },
};

export default config;
