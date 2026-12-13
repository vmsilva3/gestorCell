'use client';

import { useActionState, useState } from 'react';
import { adicionarItemAcao, definirAtivoItemAcao, type EstadoLista } from '@/lib/listas/acoes.ts';
import type { ItemLista } from '@/lib/listas/dados.ts';
import { Formulario } from '@/components/Formulario.tsx';

/** Item em pílula, como no protótipo: × desativa; desativado fica apagado com ↺ para reativar. */
type AcaoLista = (anterior: EstadoLista, form: FormData) => Promise<EstadoLista>;

function ItemDaLista({ item, tipo, definirAtivo }: { item: ItemLista; tipo: string; definirAtivo: AcaoLista }) {
  const [estado, acao, enviando] = useActionState<EstadoLista, FormData>(definirAtivo, {});
  return (
    <>
      <li className={item.ativo ? 'pilula pilula-marcador' : 'pilula pilula-marcador pilula-inativa'}>
        {item.ativo ? <span>{item.nome}</span> : <s>{item.nome}</s>}
        <form action={acao} className="form-marcador">
          <input type="hidden" name="tipo" value={tipo} />
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="ativo" value={item.ativo ? 'nao' : 'sim'} />
          <button type="submit" className="tirar-marcador" disabled={enviando}
            aria-label={`${item.ativo ? 'Desativar' : 'Reativar'} ${item.nome}`} title={item.ativo ? 'Desativar' : 'Reativar'}>
            {item.ativo ? '×' : '↺'}
          </button>
        </form>
      </li>
      {estado.erro ? <li className="erro" role="alert">{estado.erro}</li> : null}
    </>
  );
}

export function ListaEditavel({ tipo, titulo, ajuda, itens, maximo, adicionar = adicionarItemAcao, definirAtivo = definirAtivoItemAcao }: {
  tipo: string; titulo: string; ajuda: string; itens: ItemLista[]; maximo: number; adicionar?: AcaoLista; definirAtivo?: AcaoLista;
}) {
  const [estado, acao, enviando] = useActionState<EstadoLista, FormData>(adicionar, {});
  const [aberto, setAberto] = useState(false);
  const id = `novo-${tipo}`;
  const ativos = itens.filter((i) => i.ativo);
  const desativados = itens.filter((i) => !i.ativo);
  return (
    <section className="painel lista-editavel" aria-labelledby={`t-lista-${tipo}`}>
      <h2 id={`t-lista-${tipo}`}>{titulo}</h2>
      <p className="discreto">{ajuda}</p>
      <ul className="pilulas-escolha" aria-label={titulo}>
        {ativos.map((i) => <ItemDaLista key={i.id} item={i} tipo={tipo} definirAtivo={definirAtivo} />)}
        {!aberto ? <li><button type="button" className="pilula pilula-adicionar" onClick={() => setAberto(true)} aria-label={`Adicionar em ${titulo}`}>+ Adicionar</button></li> : null}
      </ul>
      {aberto ? (
        <Formulario action={acao} estado={estado} limparAoSalvar className="linha-acao form-novo-marcador">
          <input type="hidden" name="tipo" value={tipo} />
          <label htmlFor={id} className="visualmente-oculto">Novo item em {titulo}</label>
          <input id={id} name="nome" maxLength={maximo} placeholder="Novo item" autoComplete="off" autoFocus />
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Adicionar'}</button>
          <button type="button" className="link-botao" onClick={() => setAberto(false)}>Fechar</button>
        </Formulario>
      ) : null}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      {desativados.length ? (
        <details className="desativados-lista">
          <summary className="link-acao">Desativados ({desativados.length})</summary>
          <ul className="pilulas-escolha">{desativados.map((i) => <ItemDaLista key={i.id} item={i} tipo={tipo} definirAtivo={definirAtivo} />)}</ul>
        </details>
      ) : null}
    </section>
  );
}
