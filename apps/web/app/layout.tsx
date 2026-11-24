import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globais.css';

export const metadata: Metadata = {
  title: 'GestorCell',
  description: 'Gestão para lojas de celular: estoque por IMEI, vendas, assistência e financeiro.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
