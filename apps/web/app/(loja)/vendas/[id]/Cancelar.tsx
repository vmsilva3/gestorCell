'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { cancelarVendaAcao, type EstadoCancelar } from '@/lib/vendas/acoes.ts';

export function CancelarVenda({ id, temTroca }: { id: string; temTroca: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoCancelar, FormData>(cancelarVendaAcao, {});
  return (
    <Formulario action={acao} className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={id} />
      <div className="campo">
        <label htmlFor="motivo-cancelamento">Motivo do cancelamento</label>
        <input id="motivo-cancelamento" name="motivo" maxLength={300} required placeholder="Cliente desistiu, aparelho com defeito…" />
      </div>
      <label className="opcao">
        <input type="checkbox" name="confirmar" value="sim" required />
        Cancelar: os itens voltam ao estoque, os pagamentos saem do caixa aberto como estorno{temTroca ? ' e o aparelho da troca é devolvido ao cliente' : ''}
      </label>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Cancelando…' : 'Cancelar venda'}</button>
      </div>
    </Formulario>
  );
}
