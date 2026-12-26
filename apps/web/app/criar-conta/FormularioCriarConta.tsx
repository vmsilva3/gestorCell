'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { CaixaAceite } from '@/components/CaixaAceite.tsx';
import { Campo } from '@/components/Campo.tsx';
import { useFormularioSemPerder } from '@/components/useFormularioSemPerder.ts';
import { criarConta, type EstadoCriarConta } from '@/lib/cadastro/acoes.ts';
import { SENHA_MINIMA } from '@/lib/cadastro/regras.ts';

export function FormularioCriarConta() {
  const [estado, acao, enviando] = useActionState<EstadoCriarConta, FormData>(criarConta, {});
  const formulario = useFormularioSemPerder(estado, acao);

  if (estado.enviadoPara) {
    return (
      <div role="status" className="aviso-sucesso">
        <h2>Confirme seu e-mail</h2>
        <p>Enviamos um link para <strong>{estado.enviadoPara}</strong>. Abra o e-mail neste aparelho e toque no link para terminar de criar a loja.</p>
        <p className="discreto">Não chegou em alguns minutos? Veja a caixa de spam.</p>
      </div>
    );
  }

  const e = estado.erros ?? {};
  const v = estado.valores;
  return (
    <form {...formulario} className="formulario" noValidate>
      <Campo nome="loja" rotulo="Nome da loja" autoComplete="organization" autoCapitalize="words" required maxLength={120}
        defaultValue={v?.loja ?? ''} erro={e.loja} />
      <Campo nome="nome" rotulo="Seu nome" autoComplete="name" autoCapitalize="words" required maxLength={120}
        defaultValue={v?.nome ?? ''} erro={e.nome} />
      <Campo nome="email" rotulo="E-mail" type="email" autoComplete="email" inputMode="email" required
        defaultValue={v?.email ?? ''} erro={e.email} />
      <Campo nome="senha" rotulo="Senha" senhaComOlho autoComplete="new-password" required minLength={SENHA_MINIMA}
        ajuda={`Pelo menos ${SENHA_MINIMA} caracteres.`} erro={e.senha} />
      <CaixaAceite erro={e.aceite} />
      {estado.erroGeral ? <p className="erro" role="alert">{estado.erroGeral}</p> : null}
      <button type="submit" className="botao-principal" disabled={enviando}>
        {enviando ? 'Criando a conta…' : 'Criar conta da loja'}
      </button>
      <p className="rodape-formulario">Já tem conta? <Link href="/entrar">Entrar</Link></p>
    </form>
  );
}
