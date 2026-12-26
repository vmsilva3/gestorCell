'use client';

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import { CaixaAceite } from '@/components/CaixaAceite.tsx';
import { Campo } from '@/components/Campo.tsx';
import { criarConta, type EstadoCriarConta } from '@/lib/cadastro/acoes.ts';
import { SENHA_MINIMA } from '@/lib/cadastro/regras.ts';

export function FormularioCriarConta() {
  const [estado, acao, enviando] = useActionState<EstadoCriarConta, FormData>(criarConta, {});
  const form = useRef<HTMLFormElement>(null);

  // deu erro: vai ao primeiro campo a corrigir (o leitor de tela lê o rótulo e o erro)
  useEffect(() => {
    if (estado.erros) form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }, [estado]);

  /**
   * Com <form action>, o React limpa a senha e o aceite quando volta erro. O
   * envio passa por aqui para não perder nada. O `action` continua no
   * formulário: antes de a página carregar toda, sem ele, o navegador mandaria
   * a senha no endereço.
   */
  function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const dados = new FormData(ev.currentTarget);
    startTransition(() => acao(dados));
  }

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
    <form ref={form} action={acao} onSubmit={enviar} className="formulario" noValidate>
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
