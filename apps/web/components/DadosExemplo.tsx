'use client';

import { useActionState } from 'react';
import { apagarExemplosAcao, carregarExemplosAcao, type EstadoExemplos } from '@/lib/exemplos/acoes.ts';

/** Apagar os dados de exemplo, com confirmação. Usado no Início e em Configurações. */
export function ApagarExemplos({ idPrefixo }: { idPrefixo: string }) {
  const [estado, acao, enviando] = useActionState<EstadoExemplos, FormData>(apagarExemplosAcao, {});
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return (
    <form action={acao} className="formulario-acao sem-borda">
      <label className="opcao" htmlFor={`${idPrefixo}-confirmar`}>
        <input id={`${idPrefixo}-confirmar`} type="checkbox" name="confirmar" value="sim" required />
        Apagar os aparelhos, acessórios, a entrada e o fornecedor de exemplo (o que é seu não é tocado)
      </label>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Apagando…' : 'Apagar dados de exemplo'}</button>
      </div>
    </form>
  );
}

export function CarregarExemplos() {
  const [estado, acao, enviando] = useActionState<EstadoExemplos>(carregarExemplosAcao, {});
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return (
    <form action={acao}>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Carregando…' : 'Carregar dados de exemplo'}</button>
    </form>
  );
}
