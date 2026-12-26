'use client';

import { useActionState } from 'react';
import { CaixaAceite } from '@/components/CaixaAceite.tsx';
import { Campo } from '@/components/Campo.tsx';
import { useFormularioSemPerder } from '@/components/useFormularioSemPerder.ts';
import { concluirCadastro, type EstadoConcluir } from '@/lib/cadastro/acoes.ts';
import type { DadosLoja } from '@/lib/cadastro/regras.ts';

/** `aceitoEm`: data do aceite feito no "Criar conta"; sem ele, a caixa aparece aqui. */
export function FormularioConcluir({ inicial, aceitoEm }: { inicial: DadosLoja; aceitoEm: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoConcluir, FormData>(concluirCadastro, {});
  const formulario = useFormularioSemPerder(estado, acao);
  const e = estado.erros ?? {};
  const v = estado.valores ?? inicial;
  return (
    <form {...formulario} className="formulario" noValidate>
      <Campo nome="loja" rotulo="Nome da loja" autoComplete="organization" required maxLength={120}
        defaultValue={v.loja} erro={e.loja} />
      <Campo nome="nome" rotulo="Seu nome" autoComplete="name" required maxLength={120}
        defaultValue={v.nome} erro={e.nome} />
      {aceitoEm ? (
        <p className="discreto">Você aceitou os <a href="/termos" target="_blank" rel="noreferrer">Termos de uso</a> e
          a <a href="/privacidade" target="_blank" rel="noreferrer">Política de privacidade</a> em {aceitoEm}.</p>
      ) : <CaixaAceite erro={e.aceite} />}
      {estado.erroGeral ? <p className="erro" role="alert">{estado.erroGeral}</p> : null}
      <button type="submit" className="botao-principal" disabled={enviando}>
        {enviando ? 'Criando a loja…' : 'Criar minha loja'}
      </button>
    </form>
  );
}
