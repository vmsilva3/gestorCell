'use client';

import { useState, type ChangeEvent, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id'> & {
  id: string;
  rotulo: string;
  ajuda?: string;
  /** Texto do botão (padrão: "Escolher arquivo"). */
  botao?: string;
};

/**
 * Campo de arquivo em português. O campo nativo mostra "Choose File / No file
 * chosen" na língua do navegador; aqui ele fica oculto (mas acessível pelo
 * rótulo e pelo teclado) e o botão e o nome do arquivo são nossos.
 */
export function CampoArquivo({ id, rotulo, ajuda, botao = 'Escolher arquivo', onChange, disabled, ...resto }: Props) {
  const [nome, setNome] = useState('');
  function mudou(e: ChangeEvent<HTMLInputElement>) {
    setNome(e.target.files?.[0]?.name ?? '');
    onChange?.(e);
  }
  return (
    <div className="campo campo-arquivo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="linha-arquivo">
        <input id={id} type="file" className="visualmente-oculto" disabled={disabled} onChange={mudou}
          aria-describedby={ajuda ? `${id}-ajuda` : undefined} {...resto} />
        <label htmlFor={id} aria-hidden="true" className={disabled ? 'botao-neutro botao-pequeno desabilitado' : 'botao-neutro botao-pequeno'}>{botao}</label>
        <span className="nome-arquivo">{nome || 'Nenhum arquivo escolhido'}</span>
      </div>
      {ajuda ? <p id={`${id}-ajuda`} className="ajuda">{ajuda}</p> : null}
    </div>
  );
}
