import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Hanken_Grotesk } from 'next/font/google';
import './globais.css';

const fonte = Hanken_Grotesk({ subsets: ['latin'], display: 'swap', variable: '--fonte' });

export const metadata: Metadata = {
  title: 'GestorCell',
  description: 'Gestão para lojas de celular: estoque por IMEI, vendas, assistência e financeiro.',
  applicationName: 'GestorCell',
  appleWebApp: { capable: true, title: 'GestorCell', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#EEF1F0',
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={fonte.variable}>
      <body>{children}</body>
    </html>
  );
}
