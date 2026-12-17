import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Recibo } from '@/components/Recibo.tsx';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { reciboDaVenda } from '@/lib/recibo/dados.ts';
import { caminhoDaLogo } from '@/lib/etiquetas/modelos.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';

export const metadata: Metadata = { title: 'Recibo · Givtec' };

export default async function ImprimirRecibo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  const s = await exigirPermissaoTela('venda.ver');
  const [{ id }, { formato: f }] = await Promise.all([params, searchParams]);
  const formato = f === '80mm' ? '80mm' : 'a4';
  const [r, caminhoLogo] = await comEmpresa(contexto(s), async (tx) => [await reciboDaVenda(tx, id), await caminhoDaLogo(tx)] as const);
  if (!r) notFound();
  const logo = await linkDaLogo(caminhoLogo);
  return (
    <div className={`impressao impressao-recibo-${formato}`}>
      <style>{formato === '80mm' ? '@page { size: 80mm auto; margin: 3mm; }' : '@page { size: A4; margin: 15mm; }'}</style>
      <header className="barra-impressao">
        <Link href={`/vendas/${id}`} className="voltar">‹ Venda</Link>
        <Link href={`/recibo/${id}?formato=${formato === 'a4' ? '80mm' : 'a4'}`} className="discreto">
          {formato === 'a4' ? 'Ver em bobina de 80 mm' : 'Ver em folha A4'}
        </Link>
        <BotaoImprimir />
      </header>
      <Recibo r={r} formato={formato} logo={logo} />
    </div>
  );
}
