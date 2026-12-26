'use client';

import { startTransition, useEffect, useRef, type FormEvent } from 'react';

/**
 * Formulário das telas de acesso que não perde o que foi digitado quando volta
 * erro, e leva o cursor ao primeiro campo a corrigir (o leitor de tela lê o
 * rótulo e o erro).
 *
 * Com <form action>, o React limpa os campos depois do envio. O envio passa por
 * `enviar` para não perder nada. O `action` continua no formulário, junto com o
 * `onSubmit`: antes de a página carregar toda, sem ele, o navegador mandaria a
 * senha no endereço.
 */
export function useFormularioSemPerder(estado: unknown, acao: (dados: FormData) => void) {
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }, [estado]);

  function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const dados = new FormData(ev.currentTarget);
    startTransition(() => acao(dados));
  }

  return { ref: form, action: acao, onSubmit: enviar };
}
