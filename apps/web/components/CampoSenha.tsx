'use client';

import { useState, type InputHTMLAttributes } from 'react';

/** Campo de senha com o botão de olho para mostrar ou esconder o que foi digitado. */
export function CampoSenha({ oQue = 'a senha', ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { id: string; oQue?: string }) {
  const [visivel, setVisivel] = useState(false);
  return (
    <span className="campo-senha">
      {/* à vista, o campo vira texto comum: sem maiúscula nem correção automática do celular */}
      <input autoCapitalize="none" autoCorrect="off" spellCheck={false} {...props} type={visivel ? 'text' : 'password'} />
      <button type="button" className="olho-senha" aria-controls={props.id} aria-pressed={visivel}
        aria-label={`${visivel ? 'Esconder' : 'Mostrar'} ${oQue}`} onClick={() => setVisivel((v) => !v)}>
        {visivel ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 9 5 9 7a10.6 10.6 0 0 1-2.6 3.6M6.1 6.1C4.2 7.4 3 9.3 3 12c0 2 4 7 9 7a9.6 9.6 0 0 0 4-.9" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c0-2 4-7 9-7s9 5 9 7-4 7-9 7-9-5-9-7z" /><circle cx="12" cy="12" r="2.5" /></svg>
        )}
      </button>
    </span>
  );
}
