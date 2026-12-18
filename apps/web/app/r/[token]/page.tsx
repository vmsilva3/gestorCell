import type { Metadata } from 'next';
import { Recibo } from '@/components/Recibo.tsx';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';
import { lerLogoDoLink, lerReciboPublico } from '@/lib/db/index.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';

// Recibo pelo link que a loja mandou: abre sem login, só com o token (aleatório).
export const metadata: Metadata = { title: 'Recibo', robots: { index: false, follow: false } };

export default async function ReciboDoCliente({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [r, caminhoLogo] = await Promise.all([lerReciboPublico(token), lerLogoDoLink('recibo', token)]);
  if (!r) {
    return (
      <main className="pagina">
        <h1>Recibo não encontrado</h1>
        <p className="discreto">Confira o link que a loja mandou. Link vencido ou trocado não abre mais: peça um novo à loja.</p>
      </main>
    );
  }
  const logo = await linkDaLogo(caminhoLogo);
  return (
    <div className="impressao impressao-recibo-a4">
      <style>{'@page { size: A4; margin: 15mm; }'}</style>
      <header className="barra-impressao">
        <span className="discreto">Guarde este recibo: ele vale como garantia.</span>
        <BotaoImprimir />
      </header>
      <Recibo r={r} formato="a4" logo={logo} />
    </div>
  );
}
