'use client';

import { useActionState } from 'react';
import { formatarWhatsapp } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarWhatsappDonoAcao, type EstadoCaixa } from '@/lib/caixa/acoes.ts';

export function ConfigWhatsappDono({ numero }: { numero: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoCaixa, FormData>(salvarWhatsappDonoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="campo">
        <label htmlFor="whatsappDono">WhatsApp do dono</label>
        <input id="whatsappDono" name="whatsappDono" inputMode="tel" autoComplete="off" defaultValue={numero ? formatarWhatsapp(numero) : ''} placeholder="(11) 98765-4321" />
        <p className="ajuda">Vazio: o WhatsApp abre para escolher o contato.</p>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao"><button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar WhatsApp do dono'}</button></div>
    </Formulario>
  );
}
