'use client';

import { startTransition, useEffect, useRef, type FormEvent, type FormHTMLAttributes } from 'react';

type Props = Omit<FormHTMLAttributes<HTMLFormElement>, 'action' | 'onSubmit'> & {
  /** A ação do useActionState (ou qualquer ação que recebe o FormData). */
  action: (dados: FormData) => void;
  /** Resposta da última ação; com `limparAoSalvar`, o formulário limpa quando ela trouxer `ok`. */
  estado?: { ok?: unknown } | undefined;
  /** Limpa os campos depois de dar certo (ex.: adicionar item, registrar baixa). */
  limparAoSalvar?: boolean;
  /** Roda antes de enviar (ex.: guardar o que foi enviado). */
  antesDeEnviar?: () => void;
};

/**
 * Formulário que não perde o que foi digitado quando a ação devolve erro.
 * Com <form action={fn}>, o React 19 limpa todos os campos depois de cada
 * envio, deu certo ou não. Aqui o envio passa pelo onSubmit (o navegador
 * ainda confere os campos obrigatórios) e só limpamos quando dá certo, se
 * o formulário pedir.
 */
export function Formulario({ action, estado, limparAoSalvar = false, antesDeEnviar, children, ...resto }: Props) {
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (limparAoSalvar && estado?.ok) ref.current?.reset();
  }, [estado, limparAoSalvar]);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const quem = (e.nativeEvent as SubmitEvent).submitter;
    const dados = new FormData(e.currentTarget, quem instanceof HTMLElement ? quem : null);
    antesDeEnviar?.();
    startTransition(() => action(dados));
  }

  return <form {...resto} ref={ref} onSubmit={enviar}>{children}</form>;
}
