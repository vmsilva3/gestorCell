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
  /** Ajusta os dados antes de enviar (ex.: reduzir a imagem escolhida). */
  preparar?: (dados: FormData) => Promise<FormData>;
};

/**
 * Formulário que não perde o que foi digitado quando a ação devolve erro.
 * Com <form action={fn}>, o React 19 limpa todos os campos depois de cada
 * envio, deu certo ou não. Aqui o envio passa pelo onSubmit (o navegador
 * ainda confere os campos obrigatórios) e só limpamos quando dá certo, se
 * o formulário pedir.
 */
export function Formulario({ action, estado, limparAoSalvar = false, antesDeEnviar, preparar, children, ...resto }: Props) {
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (limparAoSalvar && estado?.ok) ref.current?.reset();
  }, [estado, limparAoSalvar]);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const quem = (e.nativeEvent as SubmitEvent).submitter;
    let dados = new FormData(e.currentTarget, quem instanceof HTMLElement ? quem : null);
    antesDeEnviar?.();
    if (preparar) dados = await preparar(dados);
    startTransition(() => action(dados));
  }

  return <form {...resto} ref={ref} onSubmit={(e) => { void enviar(e); }}>{children}</form>;
}
