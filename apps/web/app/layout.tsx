import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Hanken_Grotesk } from 'next/font/google';
import './globais.css';

const fonte = Hanken_Grotesk({ subsets: ['latin'], display: 'swap', variable: '--fonte' });

export const metadata: Metadata = {
  title: 'GestorCell',
  description: 'Gestão para lojas de celular: estoque por IMEI, vendas, assistência e financeiro.',
  applicationName: 'GestorCell',
  other: { google: 'notranslate' },
  appleWebApp: { capable: true, title: 'GestorCell', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Como nos aplicativos: sem zoom sozinho ao tocar num campo nem por toque
  // duplo. No iPhone o gesto de pinça continua para quem precisa (acessibilidade).
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#EEF1F0',
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    // translate="no": o sistema é só em português, e a tradução automática do
    // navegador (Chrome, Edge) altera a página por baixo do React e quebra a tela.
    <html lang="pt-BR" translate="no" className={fonte.variable}>
      <body>{children}</body>
    </html>
  );
}
