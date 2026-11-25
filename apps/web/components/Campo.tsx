import type { InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name'> & {
  nome: string;
  rotulo: string;
  erro?: string | undefined;
  ajuda?: string;
};

/** Campo com rótulo, ajuda e erro ligados por aria-describedby (acessibilidade AA). */
export function Campo({ nome, rotulo, erro, ajuda, ...resto }: Props) {
  const idErro = `${nome}-erro`;
  const idAjuda = `${nome}-ajuda`;
  const descritores = [ajuda ? idAjuda : null, erro ? idErro : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="campo">
      <label htmlFor={nome}>{rotulo}</label>
      <input id={nome} name={nome} aria-invalid={erro ? true : undefined} aria-describedby={descritores} {...resto} />
      {ajuda ? <p id={idAjuda} className="ajuda">{ajuda}</p> : null}
      {erro ? <p id={idErro} className="erro">{erro}</p> : null}
    </div>
  );
}
