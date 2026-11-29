'use client';

import { useActionState } from 'react';
import { formatarPercentualBps } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarConfigPixAcao, type EstadoSinal } from '@/lib/os/acoesSinal.ts';
import type { ConfigPix as Config } from '@/lib/os/sinal.ts';

export function ConfigPix({ config }: { config: Config }) {
  const [estado, acao, enviando] = useActionState<EstadoSinal, FormData>(salvarConfigPixAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="pixChave">Chave Pix da loja</label>
          <input id="pixChave" name="pixChave" defaultValue={config.chave ?? ''} placeholder="CNPJ, e-mail, +55 telefone…" autoComplete="off" />
        </div>
        <div className="campo">
          <label htmlFor="pixNome">Nome no Pix</label>
          <input id="pixNome" name="pixNome" maxLength={25} defaultValue={config.nome ?? ''} placeholder="Como aparece no banco" />
          <p className="ajuda">Até 25 letras. Vazio: o nome da loja.</p>
        </div>
        <div className="campo">
          <label htmlFor="pixCidade">Cidade no Pix</label>
          <input id="pixCidade" name="pixCidade" maxLength={15} defaultValue={config.cidade ?? ''} />
        </div>
        <div className="campo">
          <label htmlFor="sinal">Sinal do orçamento (%)</label>
          <input id="sinal" name="sinal" inputMode="decimal" defaultValue={config.sinalBps ? formatarPercentualBps(config.sinalBps) : ''} placeholder="0" />
          <p className="ajuda">Vazio ou zero: o link não pede sinal.</p>
        </div>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar Pix e sinal'}</button></div>
    </Formulario>
  );
}
