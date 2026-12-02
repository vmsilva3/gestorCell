'use client';

import { useActionState } from 'react';
import { concluirInventarioAcao, type EstadoConclusao } from '@/lib/inventario/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';

export function Concluir({ id, faltando, naoContados, podeBaixa, baixarMarcado = false }: { id: string; faltando: number; naoContados: number; podeBaixa: boolean; baixarMarcado?: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoConclusao, FormData>(concluirInventarioAcao, {});
  return (
    <Formulario action={acao} className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={id} />
      <fieldset className="campo">
        <legend>Ao concluir</legend>
        <label className="opcao"><input type="checkbox" name="ajustarProdutos" value="sim" defaultChecked /> Ajustar o saldo dos acessórios bipados para o que foi contado</label>
        {naoContados > 0 ? (
          <label className="opcao"><input type="checkbox" name="zerarNaoContados" value="sim" /> Zerar os {naoContados} acessório(s) que não foram bipados</label>
        ) : null}
        {faltando > 0 && podeBaixa ? (
          <label className="opcao"><input type="checkbox" name="baixarFaltantes" value="sim" defaultChecked={baixarMarcado} /> Dar baixa nos {faltando} aparelho(s) faltando (motivo Balanço)</label>
        ) : null}
      </fieldset>
      <p className="ajuda">O resultado fica guardado. Baixa e ajuste não se desfazem: confira antes.</p>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Concluindo…' : 'Concluir inventário'}</button>
      </div>
    </Formulario>
  );
}
