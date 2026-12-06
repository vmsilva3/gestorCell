'use client';

import { useActionState } from 'react';
import { CaixaAceite } from '@/components/CaixaAceite.tsx';
import { aceitarTermos, type EstadoAceitar } from '@/lib/termos/acoes.ts';

export function FormularioAceitar() {
  const [estado, acao, enviando] = useActionState<EstadoAceitar, FormData>(aceitarTermos, {});
  return (
    <form action={acao} className="formulario" noValidate>
      <CaixaAceite erro={estado.erro} />
      <button type="submit" className="botao-principal" disabled={enviando}>
        {enviando ? 'Salvando…' : 'Aceitar e continuar'}
      </button>
    </form>
  );
}
