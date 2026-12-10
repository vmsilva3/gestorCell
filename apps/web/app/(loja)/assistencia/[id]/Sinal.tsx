'use client';

import { useActionState } from 'react';
import { formatarReais } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { devolverSinalAcao, registrarSinalAcao, type EstadoSinal } from '@/lib/os/acoesSinal.ts';
import type { SinalDaOs } from '@/lib/os/sinal.ts';

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** Sinal da OS: quem vende registra o que recebeu (entra no caixa) ou devolve; os outros só veem. */
export function Sinal({ osId, sinal, sugerido, podeReceber }: { osId: string; sinal: SinalDaOs | null; sugerido: number; podeReceber: boolean }) {
  const [reg, registrar, registrando] = useActionState<EstadoSinal, FormData>(registrarSinalAcao, {});
  const [dev, devolver, devolvendo] = useActionState<EstadoSinal, FormData>(devolverSinalAcao, {});
  if (sinal) {
    return (
      <>
        <p><span className="forte">Sinal recebido: {formatarReais(sinal.valor)}</span> <span className="discreto">({sinal.forma === 'pix' ? 'Pix' : 'dinheiro'}, {sinal.quando}). Abate na entrega.</span></p>
        {reg.ok ? <p className="aviso-ok" role="status">{reg.ok}</p> : null}
        {podeReceber ? <details>
          <summary>Devolver o sinal ao cliente</summary>
          <Formulario action={devolver} estado={dev} className="formulario-acao sem-borda">
            <input type="hidden" name="osId" value={osId} />
            <label htmlFor="sinal-motivo">Motivo da devolução</label>
            <input id="sinal-motivo" name="motivo" maxLength={300} placeholder="Ex.: cliente desistiu do conserto" />
            {dev.erro ? <p className="erro" role="alert">{dev.erro}</p> : null}
            <button type="submit" className="botao-neutro botao-pequeno" disabled={devolvendo}>Devolver {formatarReais(sinal.valor)}</button>
          </Formulario>
        </details> : null}
      </>
    );
  }
  if (!podeReceber) return null;
  return (
    <Formulario action={registrar} estado={reg} className="formulario-acao sem-borda" aria-label="Registrar sinal">
      <input type="hidden" name="osId" value={osId} />
      {dev.ok ? <p className="aviso-ok" role="status">{dev.ok}</p> : null}
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="sinal-valor">Sinal recebido (R$)</label>
          <input id="sinal-valor" name="valor" inputMode="decimal" defaultValue={sugerido > 0 ? reais(sugerido) : ''} placeholder="0,00" />
        </div>
        <div className="campo">
          <label htmlFor="sinal-forma">Como pagou</label>
          <select id="sinal-forma" name="forma" defaultValue="pix"><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option></select>
        </div>
      </div>
      <p className="ajuda">Confira o comprovante do Pix antes de registrar. O sinal entra no caixa aberto e abate na entrega.</p>
      {reg.erro ? <p className="erro" role="alert">{reg.erro}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={registrando}>Registrar sinal</button></div>
    </Formulario>
  );
}
