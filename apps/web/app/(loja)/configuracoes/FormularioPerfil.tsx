'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { PERMISSOES, type Permissao } from '@gestorcell/core';
import { Formulario } from '@/components/Formulario.tsx';
import { salvarPerfilAcao, type EstadoPerfil } from '@/lib/perfis/acoes.ts';

/** Criar perfil (sem id) ou mudar nome e permissões. Só marca o que eu também tenho. */
export function FormularioPerfil({ id, nome, marcadas, minhas, sensiveis }: {
  id?: string; nome: string; marcadas: readonly string[]; minhas: readonly string[]; sensiveis: readonly string[];
}) {
  const [estado, acao, enviando] = useActionState<EstadoPerfil, FormData>(salvarPerfilAcao, {});
  const todas = Object.keys(PERMISSOES) as Permissao[];
  const grupo = (titulo: string, lista: Permissao[]) => (
    <fieldset className="grupo-permissoes">
      <legend>{titulo}</legend>
      {lista.map((k) => {
        const minha = minhas.includes(k);
        return (
          <label key={k} className={minha ? 'opcao-permissao' : 'opcao-permissao sem-poder'}>
            <input type="checkbox" name="permissoes" value={k} defaultChecked={marcadas.includes(k)} disabled={!minha} />
            <span>{PERMISSOES[k]}{minha ? null : <span className="discreto"> · você não tem</span>}</span>
          </label>
        );
      })}
    </fieldset>
  );
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda formulario-perfil" noValidate>
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {/* permissão marcada que eu não tenho continua no perfil */}
      {marcadas.filter((k) => !minhas.includes(k)).map((k) => <input key={k} type="hidden" name="permissoes" value={k} />)}
      <div className="campo">
        <label htmlFor="nome-perfil">Nome do perfil</label>
        <input id="nome-perfil" name="nome" defaultValue={nome} maxLength={60} placeholder="Ex.: Caixa" aria-invalid={estado.erros?.nome ? true : undefined} />
        {estado.erros?.nome ? <p className="erro">{estado.erros.nome}</p> : null}
      </div>
      {grupo('Permissões', todas.filter((k) => !sensiveis.includes(k)))}
      {grupo('Permissões sensíveis', todas.filter((k) => sensiveis.includes(k)))}
      {estado.erros?.permissoes ? <p className="erro" role="alert">{estado.erros.permissoes}</p> : null}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : id ? 'Salvar permissões' : 'Criar perfil'}</button>
        <Link href={`/configuracoes?aba=permissoes${id ? `&perfil=${id}` : ''}`} className="link-botao">Cancelar</Link>
      </div>
    </Formulario>
  );
}
