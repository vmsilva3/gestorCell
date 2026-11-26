'use client';

import { useActionState } from 'react';
import { Campo } from '@/components/Campo.tsx';
import { definirSenha, type EstadoSenha } from '@/lib/auth/senha.ts';

export function FormularioSenha() {
  const [estado, acao, enviando] = useActionState<EstadoSenha, FormData>(definirSenha, {});
  return (
    <form action={acao} className="formulario" noValidate>
      <Campo nome="senha" rotulo="Senha" type="password" autoComplete="new-password" required minLength={8} ajuda="Pelo menos 8 caracteres." />
      <Campo nome="repetida" rotulo="Repita a senha" type="password" autoComplete="new-password" required />
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <button type="submit" className="botao-principal" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar senha e entrar'}</button>
    </form>
  );
}
