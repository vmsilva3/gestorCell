'use client';

import { useActionState } from 'react';
import { formatarPercentualBps } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarConfigVendaAcao, type EstadoConfigVenda } from '@/lib/vendas/acoes.ts';
import type { ConfigVenda as Config } from '@/lib/vendas/regras.ts';

export function ConfigVenda({ config, garantiaReparo }: { config: Config; garantiaReparo: number }) {
  const [estado, acao, enviando] = useActionState<EstadoConfigVenda, FormData>(salvarConfigVendaAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="descontoMaximo">Desconto máximo (%)</label>
          <input id="descontoMaximo" name="descontoMaximo" inputMode="decimal" defaultValue={formatarPercentualBps(config.descontoMaximoBps)} />
          <p className="ajuda">Acima disso, precisa de liberação.</p>
        </div>
        <div className="campo">
          <label htmlFor="garantiaLacrado">Garantia de lacrado (dias)</label>
          <input id="garantiaLacrado" name="garantiaLacrado" inputMode="numeric" defaultValue={config.garantiaDias.lacrado} />
        </div>
        <div className="campo">
          <label htmlFor="garantiaSeminovo">Garantia de seminovo (dias)</label>
          <input id="garantiaSeminovo" name="garantiaSeminovo" inputMode="numeric" defaultValue={config.garantiaDias.seminovo} />
        </div>
        <div className="campo">
          <label htmlFor="garantiaUsado">Garantia de usado (dias)</label>
          <input id="garantiaUsado" name="garantiaUsado" inputMode="numeric" defaultValue={config.garantiaDias.usado} />
        </div>
        <div className="campo">
          <label htmlFor="garantiaProduto">Garantia de peças (dias)</label>
          <input id="garantiaProduto" name="garantiaProduto" inputMode="numeric" defaultValue={config.garantiaDias.produto} />
          <p className="ajuda">Acessórios, peças e outros produtos. Zero: sai sem garantia.</p>
        </div>
        <div className="campo">
          <label htmlFor="garantiaReparo">Garantia do reparo (dias)</label>
          <input id="garantiaReparo" name="garantiaReparo" inputMode="numeric" defaultValue={garantiaReparo} />
          <p className="ajuda">Assistência: sugerida na entrega da OS.</p>
        </div>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar garantia e desconto'}</button>
      </div>
    </Formulario>
  );
}
