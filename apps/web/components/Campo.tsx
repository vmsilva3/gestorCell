import type { InputHTMLAttributes } from 'react';
import { CampoSenha } from '@/components/CampoSenha.tsx';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name'> & {
  nome: string;
  /** Id do campo na página; precisa ser único (padrão: o nome). */
  id?: string;
  rotulo: string;
  erro?: string | undefined;
  ajuda?: string;
  /** Campo de senha com o olho para mostrar ou esconder. */
  senhaComOlho?: boolean;
};

/** Campo com rótulo, ajuda e erro ligados por aria-describedby (acessibilidade AA). */
export function Campo({ nome, id, rotulo, erro, ajuda, senhaComOlho = false, ...resto }: Props) {
  const idCampo = id ?? nome;
  const idErro = `${idCampo}-erro`;
  const idAjuda = `${idCampo}-ajuda`;
  const descritores = [ajuda ? idAjuda : null, erro ? idErro : null].filter(Boolean).join(' ') || undefined;
  const campo = { id: idCampo, name: nome, 'aria-invalid': erro ? true : undefined, 'aria-describedby': descritores, ...resto };
  return (
    <div className="campo">
      <label htmlFor={idCampo}>{rotulo}</label>
      {senhaComOlho ? <CampoSenha {...campo} /> : <input {...campo} />}
      {ajuda ? <p id={idAjuda} className="ajuda">{ajuda}</p> : null}
      {erro ? <p id={idErro} className="erro">{erro}</p> : null}
    </div>
  );
}
