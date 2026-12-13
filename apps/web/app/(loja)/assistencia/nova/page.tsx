import type { Metadata } from 'next';
import Link from 'next/link';
import { hojeNoFuso, itensAtivos } from '@gestorcell/core';
import { checklistDaLoja } from '@/lib/checklist/dados.ts';
import { contexto, exigirPermissaoTela } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { opcoesDaEntrada } from '@/lib/entrada/salvar.ts';
import { nomeAparelho } from '@/lib/formato.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { inicioOsDoAparelho, tecnicosDaLoja } from '@/lib/os/dados.ts';
import { listarServicos } from '@/lib/os/orcamento.ts';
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
    servicos: await listarServicos(tx, true),
    checklist: itensAtivos(await checklistDaLoja(tx, 'os')).map((i) => ({ chave: i.chave, rotulo: i.rotulo })),
    // "Abrir OS de garantia" da ficha do aparelho
    inicial: aparelho ? await inicioOsDoAparelho(tx, aparelho) : null,
  }));
  return (
    <div className="pagina">
      <header className="cabecalho-pagina">
        <Link href="/assistencia" className="voltar">‹ Assistência</Link>
        <h1>Nova ordem de serviço</h1>
        <p className="discreto">Três passos, sem sair da tela. Campos com * são obrigatórios; o resto pode ficar para depois.</p>
      </header>
      <NovaOs
        empresaId={s.empresaId} usuarioId={s.usuarioId}
        modelos={d.modelos.map((m) => ({ id: m.id, rotulo: nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor }) }))}
        defeitos={d.defeitos} origens={d.origens} tecnicos={d.tecnicos} servicos={d.servicos} hoje={hojeNoFuso()}
        inicial={d.inicial} checklistItens={d.checklist}
      />
    </div>
  );
}
