'use client';

import { useActionState } from 'react';
import { Formulario } from '@/components/Formulario.tsx';
import { enviarLogoAcao, removerLogoAcao, type EstadoEtiquetas } from '@/lib/etiquetas/acoes.ts';

export function PainelLogo({ logo, podeEditar }: { logo: string | null; podeEditar: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoEtiquetas, FormData>(enviarLogoAcao, {});
  return (
    <div className="painel-logo" aria-labelledby="t-logo">
      <h3 id="t-logo">Logo da loja</h3>
      <div className="linha-logo">
        {logo ? <img src={logo} alt="Logo da loja" className="logo-atual" /> : <p className="discreto">Nenhuma logo enviada.</p>}
        {podeEditar && logo ? (
          <form action={removerLogoAcao}><button type="submit" className="link-acao">Remover logo</button></form>
        ) : null}
      </div>
      {podeEditar ? (
        <Formulario action={acao} estado={estado} limparAoSalvar className="formulario-logo">
          <label htmlFor="arquivo-logo">{logo ? 'Trocar a logo' : 'Enviar a logo'} (JPG, PNG ou WebP; fundo branco sai melhor)</label>
          <div className="linha-acao">
            <input id="arquivo-logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp" required />
            <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Enviando…' : 'Guardar logo'}</button>
          </div>
          {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
          {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
        </Formulario>
      ) : null}
    </div>
  );
}
