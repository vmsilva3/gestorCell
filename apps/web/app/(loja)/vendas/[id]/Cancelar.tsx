'use client';

import { useActionState } from 'react';
import { Confirmar } from '@/components/Confirmar.tsx';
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
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <Confirmar rotulo="Cancelar venda" titulo="Cancelar a venda?" voltar="Voltar" enviando={enviando} textoEnviando="Cancelando…">
          <p>Os itens voltam ao estoque e os pagamentos saem do caixa aberto como estorno{temTroca ? '. O aparelho da troca é devolvido ao cliente' : ''}.</p>
          <p>Não dá para desfazer o cancelamento.</p>
        </Confirmar>
      </div>
    </Formulario>
  );
}
