'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { apagarExemplosAcao, carregarExemplosAcao, type EstadoExemplos } from '@/lib/exemplos/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';
import { avisoVendasDeTeste } from '@/lib/exemplos/regras.ts';

/** Apagar os dados de exemplo, com confirmação. Usado no Início e em Configurações. */
export function ApagarExemplos({ idPrefixo, voltar, vendasDeTeste = 0 }: { idPrefixo: string; voltar: 'inicio' | 'configuracoes'; vendasDeTeste?: number }) {
  const [estado, acao, enviando] = useActionState<EstadoExemplos, FormData>(apagarExemplosAcao, {});
  const aviso = avisoVendasDeTeste(vendasDeTeste);
  return (
    <Formulario action={acao} className="formulario-acao sem-borda">
      {aviso ? <p className="aviso-atencao">{aviso} <Link href="/vendas">Ver vendas</Link></p> : null}
      <input type="hidden" name="voltar" value={voltar} />
      <label className="opcao" htmlFor={`${idPrefixo}-confirmar`}>
        <input id={`${idPrefixo}-confirmar`} type="checkbox" name="confirmar" value="sim" required />
        Apagar os aparelhos, acessórios, clientes, a entrada e o fornecedor de exemplo (o que é seu não é tocado)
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
  if (aviso === 'carregados') return <p className="aviso-ok" role="status">Dados de exemplo carregados. Veja no Estoque e em Clientes.</p>;
  return null;
}
