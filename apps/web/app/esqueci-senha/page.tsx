'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { Campo } from '@/components/Campo.tsx';
import { esqueciSenha, type EstadoEsqueci } from '@/lib/auth/senha.ts';

export default function EsqueciSenha() {
  const [estado, acao, enviando] = useActionState<EstadoEsqueci, FormData>(esqueciSenha, {});
  return (
    <main className="cartao-entrada">
      <h1>Criar nova senha</h1>
      {estado.enviado ? (
        <div role="status">
          <p>Se este e-mail tiver conta no GestorCell, enviamos um link para criar uma nova senha.</p>
          <p className="discreto">O link vale uma vez só. Abra direto do e-mail, sem encaminhar.</p>
          <p><Link href="/entrar">Voltar para Entrar</Link></p>
        </div>
      ) : (
        <form action={acao} className="formulario" noValidate>
          <Campo nome="email" rotulo="E-mail" type="email" inputMode="email" autoComplete="email" required erro={estado.erro} />
          <button type="submit" className="botao-principal" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar link'}</button>
          <p className="rodape-formulario"><Link href="/entrar">Voltar para Entrar</Link></p>
        </form>
      )}
    </main>
  );
}
