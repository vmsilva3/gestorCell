import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ComprovanteOs } from '@/components/ComprovanteOs.tsx';
import { BotaoImprimir } from '@/app/etiquetas/BotaoImprimir.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { osComoPublica } from '@/lib/os/publica.ts';
import { caminhoDaLogo } from '@/lib/etiquetas/modelos.ts';
import { linkDaLogo } from '@/lib/etiquetas/logo.ts';

export const metadata: Metadata = { title: 'Comprovante de entrada · Givtec' };

export default async function ImprimirComprovante({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  const s = await exigirPermissaoTela('os.ver');
  const [{ id }, { formato: f }] = await Promise.all([params, searchParams]);
  const formato = f === '80mm' ? '80mm' : 'a4';
  const [os, caminhoLogo] = await comEmpresa(contexto(s), async (tx) => [await osComoPublica(tx, id), await caminhoDaLogo(tx)] as const);
  if (!os) notFound();
  const logo = await linkDaLogo(caminhoLogo);
  return (
    <div className={`impressao impressao-recibo-${formato}`}>
      <style>{formato === '80mm' ? '@page { size: 80mm auto; margin: 3mm; }' : '@page { size: A4; margin: 15mm; }'}</style>
      <header className="barra-impressao">
        <Link href={`/assistencia/${id}`} className="voltar">‹ OS</Link>
        <Link href={`/comprovante/${id}?formato=${formato === 'a4' ? '80mm' : 'a4'}`} className="discreto">{formato === 'a4' ? 'Ver em bobina de 80 mm' : 'Ver em folha A4'}</Link>
        <BotaoImprimir />
      </header>
      <ComprovanteOs os={os} formato={formato} logo={logo} />
    </div>
  );
}
