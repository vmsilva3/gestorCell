'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { decidirOrcamentoPublicoAcao, type EstadoDecisao } from './acoes.ts';

/** Botões do cliente no link: aprovar ou recusar o orçamento que ele está vendo. */
export function DecidirOrcamento({ token, total }: { token: string; total: number }) {
  const [estado, acao, enviando] = useActionState<EstadoDecisao, FormData>(decidirOrcamentoPublicoAcao, {});
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="total" value={total} />
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" name="decisao" value="aprovado" className="botao-principal botao-pequeno" disabled={enviando}>Aprovar orçamento</button>
        <button type="submit" name="decisao" value="recusado" className="botao-neutro botao-pequeno" disabled={enviando}>Recusar</button>
      </div>
    </Formulario>
  );
}
