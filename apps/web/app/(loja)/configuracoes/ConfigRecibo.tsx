'use client';

import { useActionState } from 'react';
import { formatarWhatsapp, TERMO_GARANTIA_PADRAO } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarConfigReciboAcao, type EstadoConfigRecibo } from '@/lib/recibo/acoes.ts';
import type { ConfigRecibo as Config } from '@/lib/recibo/dados.ts';

export function ConfigRecibo({ config }: { config: Config }) {
  const [estado, acao, enviando] = useActionState<EstadoConfigRecibo, FormData>(salvarConfigReciboAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda" noValidate>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="endereco-loja">Endereço no recibo</label>
          <input id="endereco-loja" name="endereco" maxLength={200} defaultValue={config.endereco ?? ''} placeholder="Rua, número, bairro, cidade" />
        </div>
        <div className="campo">
          <label htmlFor="whatsapp-loja">WhatsApp da loja no recibo</label>
          <input id="whatsapp-loja" name="whatsapp" inputMode="tel" defaultValue={config.whatsapp ? formatarWhatsapp(config.whatsapp) : ''} placeholder="(11) 98765-4321" />
        </div>
      </div>
      <div className="campo">
        <label htmlFor="termo-garantia">Termo de garantia</label>
        <textarea id="termo-garantia" name="termo" rows={8} maxLength={4000} defaultValue={config.termo ?? ''} placeholder={TERMO_GARANTIA_PADRAO} />
        <p className="ajuda">Vazio usa o texto padrão (o que aparece aqui em cinza). Separe os parágrafos com uma linha em branco.</p>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar recibo e termo'}</button>
      </div>
    </Formulario>
  );
}
