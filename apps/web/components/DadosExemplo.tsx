'use client';

import { useActionState } from 'react';
import { apagarExemplosAcao, carregarExemplosAcao, type EstadoExemplos } from '@/lib/exemplos/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';

/** Apagar os dados de exemplo, com confirmação. Usado no Início e em Configurações. */
export function ApagarExemplos({ idPrefixo, voltar }: { idPrefixo: string; voltar: 'inicio' | 'configuracoes' }) {
  const [estado, acao, enviando] = useActionState<EstadoExemplos, FormData>(apagarExemplosAcao, {});
  return (
    <Formulario action={acao} className="formulario-acao sem-borda">
      <input type="hidden" name="voltar" value={voltar} />
      <label className="opcao" htmlFor={`${idPrefixo}-confirmar`}>
        <input id={`${idPrefixo}-confirmar`} type="checkbox" name="confirmar" value="sim" required />
        Apagar os aparelhos, acessórios, a entrada e o fornecedor de exemplo (o que é seu não é tocado)
      </label>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Apagando…' : 'Apagar dados de exemplo'}</button>
      </div>
    </Formulario>
  );
}

export function CarregarExemplos() {
  const [estado, acao, enviando] = useActionState<EstadoExemplos, FormData>(carregarExemplosAcao, {});
  return (
    <form action={acao}>
      <input type="hidden" name="voltar" value="configuracoes" />
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Carregando…' : 'Carregar dados de exemplo'}</button>
    </form>
  );
}

/** Aviso depois de apagar ou carregar (vem no endereço: ?exemplos=apagados). */
export function AvisoExemplos({ aviso }: { aviso: string | undefined }) {
  if (aviso === 'apagados') return <p className="aviso-ok" role="status">Dados de exemplo apagados. Agora a loja só tem o que é seu.</p>;
  if (aviso === 'carregados') return <p className="aviso-ok" role="status">Dados de exemplo carregados. Veja no Estoque.</p>;
  return null;
}
