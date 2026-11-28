'use client';

import { useActionState } from 'react';
import { formatarPercentualBps } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarConfigVendaAcao, type EstadoConfigVenda } from '@/lib/vendas/acoes.ts';
import type { ConfigVenda as Config } from '@/lib/vendas/regras.ts';

export function ConfigVenda({ config }: { config: Config }) {
  const [estado, acao, enviando] = useActionState<EstadoConfigVenda, FormData>(salvarConfigVendaAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="descontoMaximo">Desconto máximo sem liberação (%)</label>
          <input id="descontoMaximo" name="descontoMaximo" inputMode="decimal" defaultValue={formatarPercentualBps(config.descontoMaximoBps)} />
          <p className="ajuda">Acima disso, só quem tem "Dar desconto acima do limite".</p>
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
          <label htmlFor="garantiaProduto">Garantia de acessórios e peças (dias)</label>
          <input id="garantiaProduto" name="garantiaProduto" inputMode="numeric" defaultValue={config.garantiaDias.produto} />
          <p className="ajuda">Zero: o item sai sem garantia da loja.</p>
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
