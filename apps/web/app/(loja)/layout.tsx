import type { ReactNode } from 'react';
import { Casca } from '@/components/Casca.tsx';
import { exigirSessao } from '@/lib/auth/sessao.ts';

// Toda tela dentro de (loja) exige sessão com loja. Cada página ainda confere
// a própria permissão (exigirPermissao), porque o layout não roda em toda navegação.
export default async function LayoutLoja({ children }: { children: ReactNode }) {
  const sessao = await exigirSessao();
  return <Casca sessao={sessao}>{children}</Casca>;
}
