import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { pode } from '@gestorcell/core';
import { Casca } from '@/components/Casca.tsx';
import { contexto, exigirSessao } from '@/lib/auth/sessao.ts';
import { avisoDoCaixa } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { documentosAceitos } from '@/lib/termos/dados.ts';
import { aceitaPelaLoja, faltaAceite } from '@/lib/termos/regras.ts';

// Toda tela dentro de (loja) exige sessão com loja. Cada página ainda confere
// a própria permissão (exigirPermissao), porque o layout não roda em toda navegação.
export default async function LayoutLoja({ children }: { children: ReactNode }) {
  const sessao = await exigirSessao();
  // só quem usa o caixa vê o aviso (é a mesma permissão da tela Caixa)
  const verCaixa = pode(sessao.permissoes, 'venda.criar');
  // quem cuida da conta aceita os termos pela loja no próximo acesso (B2)
  const conferirTermos = aceitaPelaLoja(sessao.permissoes);
  const { caixa, termosPendentes } = verCaixa || conferirTermos
    ? await comEmpresa(contexto(sessao), async (tx) => ({
      caixa: verCaixa ? await avisoDoCaixa(tx) : null,
      termosPendentes: conferirTermos && faltaAceite(await documentosAceitos(tx)),
    }))
    : { caixa: null, termosPendentes: false };
  if (termosPendentes) redirect('/aceitar-termos');
  return <Casca sessao={sessao} caixa={caixa}>{children}</Casca>;
}
