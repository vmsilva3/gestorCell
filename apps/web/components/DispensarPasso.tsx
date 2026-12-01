'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { dispensarPassoAcao, type EstadoPasso } from '@/lib/inicio/acoes.ts';

/** Botão discreto do passo que a loja não usa, e o Desfazer. */
export function DispensarPasso({ passo, dispensar, texto, rotulo }: { passo: string; dispensar: boolean; texto: string; rotulo: string }) {
  const [estado, acao, enviando] = useActionState<EstadoPasso, FormData>(dispensarPassoAcao, {});
  return (
    <Formulario action={acao} className="dispensar-passo">
      <input type="hidden" name="passo" value={passo} />
      <input type="hidden" name="dispensar" value={dispensar ? 'sim' : 'nao'} />
      <button type="submit" className="link-botao" aria-label={rotulo} disabled={enviando}>{texto}</button>
      {estado.erro ? <span className="erro" role="alert">{estado.erro}</span> : null}
    </Formulario>
  );
}
