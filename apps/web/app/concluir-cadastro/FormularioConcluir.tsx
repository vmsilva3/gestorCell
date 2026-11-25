'use client';

import { useActionState } from 'react';
import { Campo } from '@/components/Campo.tsx';
import { concluirCadastro, type EstadoConcluir } from '@/lib/cadastro/acoes.ts';
import type { DadosLoja } from '@/lib/cadastro/regras.ts';

export function FormularioConcluir({ inicial }: { inicial: DadosLoja }) {
  const [estado, acao, enviando] = useActionState<EstadoConcluir, FormData>(concluirCadastro, {});
  const e = estado.erros ?? {};
  const v = estado.valores ?? inicial;
  return (
    <form action={acao} className="formulario" noValidate>
      <Campo nome="loja" rotulo="Nome da loja" autoComplete="organization" required maxLength={120}
        defaultValue={v.loja} erro={e.loja} />
      <Campo nome="nome" rotulo="Seu nome" autoComplete="name" required maxLength={120}
        defaultValue={v.nome} erro={e.nome} />
      {estado.erroGeral ? <p className="erro" role="alert">{estado.erroGeral}</p> : null}
      <button type="submit" className="botao-principal" disabled={enviando}>
        {enviando ? 'Criando a loja…' : 'Criar minha loja'}
      </button>
    </form>
  );
}
