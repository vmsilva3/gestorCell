'use client';

import { useActionState } from 'react';
import { entrar, type EstadoEntrar } from '@/lib/auth/acoes.ts';

export function FormularioEntrar({ volta }: { volta: string }) {
  const [estado, acao, enviando] = useActionState<EstadoEntrar, FormData>(entrar, {});
  return (
    <form action={acao} className="formulario" noValidate>
      <input type="hidden" name="volta" value={volta} />
      <label htmlFor="email">E-mail</label>
      <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required
        defaultValue={estado.email ?? ''} aria-invalid={estado.erro ? true : undefined}
        aria-describedby={estado.erro ? 'erro-entrar' : undefined} />
      <label htmlFor="senha">Senha</label>
      <input id="senha" name="senha" type="password" autoComplete="current-password" required
        aria-invalid={estado.erro ? true : undefined} aria-describedby={estado.erro ? 'erro-entrar' : undefined} />
      {estado.erro ? (
        <p id="erro-entrar" className="erro" role="alert">{estado.erro}</p>
      ) : null}
      <button type="submit" className="botao-principal" disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}
