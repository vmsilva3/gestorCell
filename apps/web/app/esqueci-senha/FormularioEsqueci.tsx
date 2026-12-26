'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { Campo } from '@/components/Campo.tsx';
import { useFormularioSemPerder } from '@/components/useFormularioSemPerder.ts';
import { esqueciSenha, type EstadoEsqueci } from '@/lib/auth/senha.ts';

export function FormularioEsqueci() {
  const [estado, acao, enviando] = useActionState<EstadoEsqueci, FormData>(esqueciSenha, {});
  const formulario = useFormularioSemPerder(estado, acao);
  if (estado.enviado) {
    return (
      <div role="status">
        <p>Se este e-mail tiver conta no Givtec, enviamos um link para criar uma nova senha.</p>
        <p className="discreto">O link vale uma vez só. Abra direto do e-mail, sem encaminhar.</p>
        <p className="rodape-formulario"><Link href="/entrar">Voltar para Entrar</Link></p>
      </div>
    );
  }
  return (
    <>
      <p className="discreto">Digite o e-mail da sua conta. Enviamos um link para você criar outra senha.</p>
      <form {...formulario} className="formulario" noValidate>
        <Campo nome="email" rotulo="E-mail" type="email" inputMode="email" autoComplete="email" required erro={estado.erro} />
        <button type="submit" className="botao-principal" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar link'}</button>
        <p className="rodape-formulario"><Link href="/entrar">Voltar para Entrar</Link></p>
      </form>
    </>
  );
}
