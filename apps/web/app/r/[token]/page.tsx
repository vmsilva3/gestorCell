import type { Metadata } from 'next';
import { Recibo } from '@/components/Recibo.tsx';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';
import { lerReciboPublico } from '@/lib/db/index.ts';

// Recibo pelo link que a loja mandou: abre sem login, só com o token (aleatório).
export const metadata: Metadata = { title: 'Recibo', robots: { index: false, follow: false } };

export default async function ReciboDoCliente({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await lerReciboPublico(token);
  if (!r) {
    return (
      <main className="pagina">
        <h1>Recibo não encontrado</h1>
        <p className="discreto">Confira o link que a loja mandou ou peça um novo.</p>
      </main>
    );
  }
  return (
    <div className="impressao impressao-recibo-a4">
      <style>{'@page { size: A4; margin: 15mm; }'}</style>
      <header className="barra-impressao">
        <span className="discreto">Guarde este recibo: ele vale como garantia.</span>
        <BotaoImprimir />
      </header>
      <Recibo r={r} formato="a4" />
    </div>
  );
}
