import type { ReactNode } from 'react';
import { pode } from '@gestorcell/core';
import { Casca } from '@/components/Casca.tsx';
import { contexto, exigirSessao } from '@/lib/auth/sessao.ts';
import { avisoDoCaixa } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';

// Toda tela dentro de (loja) exige sessão com loja. Cada página ainda confere
// a própria permissão (exigirPermissao), porque o layout não roda em toda navegação.
export default async function LayoutLoja({ children }: { children: ReactNode }) {
  const sessao = await exigirSessao();
  // só quem usa o caixa vê o aviso (é a mesma permissão da tela Caixa)
  const caixa = pode(sessao.permissoes, 'venda.criar') ? await comEmpresa(contexto(sessao), avisoDoCaixa) : null;
  return <Casca sessao={sessao} caixa={caixa}>{children}</Casca>;
}
