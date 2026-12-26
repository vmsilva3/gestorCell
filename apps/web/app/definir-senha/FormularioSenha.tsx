'use client';

import { useActionState } from 'react';
import { Campo } from '@/components/Campo.tsx';
import { useFormularioSemPerder } from '@/components/useFormularioSemPerder.ts';
import { definirSenha, type EstadoSenha } from '@/lib/auth/senha.ts';
import { SENHA_MINIMA } from '@/lib/cadastro/regras.ts';

export function FormularioSenha() {
  const [estado, acao, enviando] = useActionState<EstadoSenha, FormData>(definirSenha, {});
  const formulario = useFormularioSemPerder(estado, acao);
  const e = estado.erros ?? {};
  return (
    <form {...formulario} className="formulario" noValidate>
      <Campo nome="senha" rotulo="Senha" senhaComOlho autoComplete="new-password" required minLength={SENHA_MINIMA}
        ajuda={`Pelo menos ${SENHA_MINIMA} caracteres.`} erro={e.senha} />
      <Campo nome="repetida" rotulo="Repita a senha" senhaComOlho="a senha repetida" autoComplete="new-password" required erro={e.repetida} />
      {estado.erroGeral ? <p className="erro" role="alert">{estado.erroGeral}</p> : null}
      <button type="submit" className="botao-principal" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar senha e entrar'}</button>
    </form>
  );
}
