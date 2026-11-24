import type { NextConfig } from 'next';

const config: NextConfig = {
  // O core é publicado como TypeScript puro (sem build); o Next o transpila.
  transpilePackages: ['@gestorcell/core'],
  poweredByHeader: false,
  reactStrictMode: true,
};

export default config;
