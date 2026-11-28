'use client';

import { useActionState } from 'react';
import { adicionarItemAcao, definirAtivoItemAcao, type EstadoLista } from '@/lib/listas/acoes.ts';
import type { ItemLista } from '@/lib/listas/dados.ts';
import { Formulario } from '@/components/Formulario.tsx';

function ItemDaLista({ item }: { item: ItemLista }) {
  const [estado, acao, enviando] = useActionState<EstadoLista, FormData>(definirAtivoItemAcao, {});
  return (
    <li className={item.ativo ? 'item-lista' : 'item-lista inativo'}>
      <span>{item.nome}{item.ativo ? '' : ' (desativado)'}</span>
      <form action={acao}>
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="ativo" value={item.ativo ? 'nao' : 'sim'} />
        <button type="submit" className="link-botao link-neutro" disabled={enviando}
          aria-label={`${item.ativo ? 'Desativar' : 'Reativar'} ${item.nome}`}>
          {item.ativo ? 'Desativar' : 'Reativar'}
        </button>
      </form>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </li>
  );
}

export function ListaEditavel({ tipo, titulo, ajuda, itens }: { tipo: string; titulo: string; ajuda: string; itens: ItemLista[] }) {
  const [estado, acao, enviando] = useActionState<EstadoLista, FormData>(adicionarItemAcao, {});
  const id = `novo-${tipo}`;
  return (
    <div className="lista-editavel">
      <h3>{titulo}</h3>
      <p className="ajuda">{ajuda}</p>
      <ul className="itens-lista">{itens.map((i) => <ItemDaLista key={i.id} item={i} />)}</ul>
      <Formulario action={acao} estado={estado} limparAoSalvar className="linha-acao">
        <input type="hidden" name="tipo" value={tipo} />
        <label htmlFor={id} className="visualmente-oculto">Novo item em {titulo}</label>
        <input id={id} name="nome" maxLength={60} placeholder="Novo item" autoComplete="off" />
        <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>Adicionar</button>
      </Formulario>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
    </div>
  );
}
