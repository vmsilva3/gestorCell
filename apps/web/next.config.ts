import type { NextConfig } from 'next';

const config: NextConfig = {
  // O core é publicado como TypeScript puro (sem build); o Next o transpila.
  transpilePackages: ['@gestorcell/core'],
  poweredByHeader: false,
  reactStrictMode: true,
  // fotos do aparelho chegam por ação do servidor (já reduzidas no navegador; o servidor aceita até 4 MB)
  experimental: { serverActions: { bodySizeLimit: '4.5mb' } },
};

export default config;
