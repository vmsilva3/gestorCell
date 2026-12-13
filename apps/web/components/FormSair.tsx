'use client';

import type { ReactNode } from 'react';
import { sair } from '@/lib/auth/acoes.ts';
import { apagarRascunhos } from '@/lib/os/rascunho.ts';

/** Botão Sair: antes de encerrar o login, apaga o que ficou rascunhado neste aparelho. */
export function FormSair({ children }: { children: ReactNode }) {
  return (
    <form action={sair} onSubmit={() => { try { apagarRascunhos(window.localStorage); } catch { /* navegador sem armazenamento */ } }}>
      {children}
    </form>
  );
}
