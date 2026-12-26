import type { InputHTMLAttributes } from 'react';
import { CampoSenha } from '@/components/CampoSenha.tsx';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name'> & {
  nome: string;
  /** Id do campo na página; precisa ser único (padrão: o nome). */
  id?: string;
  rotulo: string;
  erro?: string | undefined;
  ajuda?: string;
  /** Campo de senha com o olho para mostrar ou esconder. Texto: o que o olho diz mostrar (padrão "a senha"). */
  senhaComOlho?: boolean | string;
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
      {senhaComOlho ? <CampoSenha {...campo} {...(typeof senhaComOlho === 'string' ? { oQue: senhaComOlho } : {})} /> : <input {...campo} />}
      {ajuda ? <p id={idAjuda} className="ajuda">{ajuda}</p> : null}
      {erro ? <p id={idErro} className="erro">{erro}</p> : null}
    </div>
  );
}
