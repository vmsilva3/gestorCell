'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { apagarExemplosAcao, carregarExemplosAcao, type EstadoExemplos } from '@/lib/exemplos/acoes.ts';
import { Confirmar } from '@/components/Confirmar.tsx';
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
      <p className="ajuda" id={`${idPrefixo}-apagar`}>Apaga os aparelhos, acessórios, clientes, a entrada e o fornecedor de exemplo. O que é seu não é tocado.</p>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <Confirmar rotulo="Apagar dados de exemplo" titulo="Apagar os dados de exemplo?" enviando={enviando} textoEnviando="Apagando…">
          <p>Os aparelhos, acessórios, clientes, a entrada e o fornecedor de exemplo saem da loja. O que é seu não é tocado.</p>
          <p>Não dá para desfazer, mas você pode carregar os exemplos de novo em Configurações.</p>
        </Confirmar>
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
