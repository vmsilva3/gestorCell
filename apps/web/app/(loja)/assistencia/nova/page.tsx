import type { Metadata } from 'next';
import Link from 'next/link';
import { hojeNoFuso } from '@gestorcell/core';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesDaEntrada } from '@/lib/entrada/salvar.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { inicioOsDoAparelho, tecnicosDaLoja } from '@/lib/os/dados.ts';
import { NovaOs } from './NovaOs.tsx';

export const metadata: Metadata = { title: 'Nova OS · GestorCell' };

export default async function PaginaNovaOs({ searchParams }: { searchParams: Promise<{ aparelho?: string }> }) {
  const s = await exigirPermissaoTela('os.criar');
  const { aparelho } = await searchParams;
  const d = await comEmpresa(contexto(s), async (tx) => ({
    modelos: (await opcoesDaEntrada(tx)).modelos,
    defeitos: await opcoesAtivas(tx, 'defeito'),
    origens: await opcoesAtivas(tx, 'origem_cliente'),
    tecnicos: await tecnicosDaLoja(tx),
    // "Abrir OS de garantia" da ficha do aparelho
    inicial: aparelho ? await inicioOsDoAparelho(tx, aparelho) : null,
  }));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/assistencia" className="voltar">‹ Assistência</Link>
        <h1>Nova OS</h1>
        <p className="discreto">Cliente, aparelho e como ele chegou. Ao abrir, imprima ou mande o comprovante de entrada.</p>
      </header>
      <NovaOs
        modelos={d.modelos.map((m) => ({ id: m.id, rotulo: nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor }) }))}
        defeitos={d.defeitos} origens={d.origens} tecnicos={d.tecnicos} hoje={hojeNoFuso()}
        inicial={d.inicial}
      />
    </div>
  );
}
