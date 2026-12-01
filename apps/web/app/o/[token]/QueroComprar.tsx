'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { aceitarOrcamentoAcao, type EstadoAceite } from './acoes.ts';

export function QueroComprar({ token }: { token: string }) {
  const [estado, acao, enviando] = useActionState<EstadoAceite, FormData>(aceitarOrcamentoAcao, {});
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
      <input type="hidden" name="token" value={token} />
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <button type="submit" className="botao-principal botao-largo" disabled={enviando}>{enviando ? 'Avisando a loja…' : 'Quero comprar'}</button>
      <p className="ajuda">A loja recebe o aviso e chama você no WhatsApp.</p>
    </Formulario>
  );
}
