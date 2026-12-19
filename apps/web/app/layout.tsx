import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Hanken_Grotesk, Inter, Sora } from 'next/font/google';
import { SCRIPT_TEMA } from '@/lib/tema/regras.ts';
import './globais.css';

// Manual da marca: Inter nos textos e números, Sora nos títulos.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--fonte' });
const sora = Sora({ subsets: ['latin'], display: 'swap', variable: '--fonte-sora' });
// Só nos papéis da loja (recibo, termo, etiqueta), que não mudam com a marca.
const papel = Hanken_Grotesk({ subsets: ['latin'], display: 'swap', variable: '--fonte-hanken', preload: false });

export const metadata: Metadata = {
  title: 'Givtec',
  description: 'Gestão para lojas de celular: estoque por IMEI, vendas, assistência e financeiro.',
  applicationName: 'Givtec',
  other: { google: 'notranslate' },
  appleWebApp: { capable: true, title: 'Givtec', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Como nos aplicativos: sem zoom sozinho ao tocar num campo nem por toque
  // duplo. No iPhone o gesto de pinça continua para quem precisa (acessibilidade).
  maximumScale: 1,
  viewportFit: 'cover',
  // a cor da barra (theme-color) acompanha o tema: quem põe é o SCRIPT_TEMA
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    // translate="no": o sistema é só em português, e a tradução automática do
    // navegador (Chrome, Edge) altera a página por baixo do React e quebra a tela.
    // suppressHydrationWarning: o data-tema é posto pelo script antes do React
    <html lang="pt-BR" translate="no" className={`${inter.variable} ${sora.variable} ${papel.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} /></head>
      <body>{children}</body>
    </html>
  );
}
