'use client';

import { useActionState, useState } from 'react';
import { desfazerCompraAcao, type EstadoDesfazer } from '@/lib/entrada/acoes.ts';

/** Desfazer a compra de cliente: só fora da impressão, com motivo. */
export function DesfazerCompra({ id, naoDesfaz }: { id: string; naoDesfaz: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoDesfazer, FormData>(desfazerCompraAcao, {});
  const [aberto, setAberto] = useState(false);
  if (estado.feito) return <p className="aviso-ok barra-impressao" role="status">{estado.feito}</p>;
  return (
    <section className="barra-impressao desfazer-compra" aria-labelledby="t-desfazer">
      <h2 id="t-desfazer" className="visualmente-oculto">Desfazer compra</h2>
      {naoDesfaz ? (
        <p className="ajuda">Desfazer compra: {naoDesfaz}</p>
      ) : !aberto ? (
        <button type="button" className="link-botao link-acao link-perigo" onClick={() => setAberto(true)}>Desfazer compra</button>
      ) : (
        <form action={acao} className="formulario-acao">
          <input type="hidden" name="id" value={id} />
          <p className="ajuda">O dinheiro volta ao caixa e os aparelhos saem do estoque (baixados com o motivo). Não dá para refazer depois.</p>
          <div className="campo">
            <label htmlFor="motivo-desfazer">Motivo</label>
            <input id="motivo-desfazer" name="motivo" maxLength={300} required placeholder="Cliente desistiu, valor digitado errado…" />
          </div>
          {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
          <div className="linha-acao">
            <button type="submit" className="botao-perigo botao-pequeno" disabled={enviando}>{enviando ? 'Desfazendo…' : 'Desfazer compra'}</button>
            <button type="button" className="link-botao" onClick={() => setAberto(false)}>Cancelar</button>
          </div>
        </form>
      )}
    </section>
  );
}
