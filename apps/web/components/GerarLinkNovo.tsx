'use client';

import { useActionState } from 'react';
import type { TipoLinkCliente } from '@gestorcell/core';
import { gerarLinkNovoAcao, type EstadoLinkNovo } from '@/lib/links/acoes.ts';
import { Confirmar } from './Confirmar.tsx';

const NOME: Record<TipoLinkCliente, string> = { recibo: 'do recibo', os: 'de acompanhamento', orcamento: 'do orçamento' };

/**
 * "Gerar link novo" do link do cliente: confirma, troca o código e mostra o
 * link novo para copiar. O anterior para de abrir.
 */
export function GerarLinkNovo({ tipo, id }: { tipo: TipoLinkCliente; id: string }) {
  const [estado, acao, enviando] = useActionState<EstadoLinkNovo, FormData>(gerarLinkNovoAcao, {});
  return (
    <form action={acao} className="gerar-link-novo">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={id} />
      <Confirmar rotulo="Gerar link novo" titulo={`Gerar um link ${NOME[tipo]} novo?`} confirmar="Gerar link novo"
        enviando={enviando} textoEnviando="Gerando…" classeBotao="link-botao link-perigo">
        O link que o cliente já recebeu para de abrir na hora. Use quando mandou para o número errado ou o link venceu.
      </Confirmar>
      {estado.link ? (
        <p className="ajuda" role="status">
          Link novo: <a href={estado.link} target="_blank" rel="noreferrer" className="quebra-tudo">{estado.link}</a>. O anterior não abre mais.
        </p>
      ) : null}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </form>
  );
}
