import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { osEncerrada, pode, type StatusOs } from '@gestorcell/core';
import { Fotos } from '@/components/Fotos.tsx';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { armazemSupabase } from '@/lib/fotos/armazem.ts';
import { assinarFotos, listarFotos } from '@/lib/fotos/dados.ts';

export const metadata: Metadata = { title: 'Fotos da OS · GestorCell' };

// Aberta pelo QR Code da ficha, no celular do técnico: câmera direto.
export default async function FotosDaOs({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissaoTela('os.ver');
  const { id } = await params;
  const r = await comEmpresa(contexto(s), async (tx) => {
    const [o] = await tx<{ numero: number; aparelho: string; status: string }[]>`
      select numero::int as numero, aparelho, status from os where id = ${/^[0-9a-f-]{36}$/i.test(id) ? id : null}`;
    return o ? { os: o, fotos: await listarFotos(tx, id, 'os') } : null;
  });
  if (!r) notFound();
  const fotos = await assinarFotos(armazemSupabase, r.fotos);
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href={`/assistencia/${id}`} className="voltar">‹ OS {String(r.os.numero).padStart(6, '0')}</Link>
        <h1>Fotos da OS {String(r.os.numero).padStart(6, '0')}</h1>
        <p className="discreto">{r.os.aparelho}. Tire as fotos: elas vão direto para a ficha.</p>
      </header>
      <Fotos itemId={id} fotos={fotos} alvo="os" camera titulo={false} podeEditar={pode(s.permissoes, 'os.criar') && !osEncerrada(r.os.status as StatusOs)} />
    </div>
  );
}
