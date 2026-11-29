'use client';

import { useState } from 'react';

/** Pix copia e cola: o cliente copia e cola no app do banco. */
export function CopiarPix({ codigo }: { codigo: string }) {
  const [aviso, setAviso] = useState('');
  return (
    <div className="campo">
      <label htmlFor="pix-copia-cola">Pix copia e cola</label>
      <textarea id="pix-copia-cola" readOnly rows={3} value={codigo} onFocus={(e) => e.currentTarget.select()} className="pix-codigo" />
      <div className="linha-acao">
        <button type="button" className="botao-principal botao-pequeno" onClick={async () => {
          try { await navigator.clipboard.writeText(codigo); setAviso('Código copiado. Cole no app do seu banco, na opção Pix copia e cola.'); }
          catch { setAviso('Selecione o código acima e copie.'); }
        }}>Copiar código Pix</button>
      </div>
      <p className="ajuda" role="status" aria-live="polite">{aviso}</p>
    </div>
  );
}
