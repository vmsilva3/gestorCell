'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { marcarPosVendaAcao, salvarLinkAvaliacaoAcao, type EstadoCliente } from '@/lib/clientes/acoes.ts';

/** "Marcar como feito" do pós-venda: grava quem fez e quando; o cliente sai da lista do marco. */
export function MarcarFeito({ vendaId, marco, nome }: { vendaId: string; marco: number; nome: string }) {
  const [estado, acao, enviando] = useActionState<EstadoCliente, FormData>(marcarPosVendaAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="form-feito">
      <input type="hidden" name="venda" value={vendaId} />
      <input type="hidden" name="marco" value={marco} />
      <button type="submit" className="botao-neutro botao-feito" disabled={enviando}>
        {enviando ? 'Marcando…' : 'Marcar como feito'}<span className="visualmente-oculto"> o contato com {nome}</span>
      </button>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </Formulario>
  );
}

/** Link de avaliação da loja no Google, usado na mensagem de 15 dias do pós-venda. */
export function ConfigAvaliacao({ link }: { link: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoCliente, FormData>(salvarLinkAvaliacaoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="campo">
        <label htmlFor="avaliacao">Link de avaliação no Google</label>
        <input id="avaliacao" name="avaliacao" type="url" inputMode="url" maxLength={300} defaultValue={link ?? ''} placeholder="https://g.page/r/…/review" />
        <p className="ajuda">No Perfil da Empresa no Google, em &quot;Pedir avaliações&quot;. Vazio: a mensagem pede a avaliação sem link.</p>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar link'}</button></div>
    </Formulario>
  );
}
