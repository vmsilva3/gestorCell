'use client';

import { useActionState, useState } from 'react';
import {
  CATEGORIAS_MARGEM, CHAVE_CONTA_DESVINCULADA, MAXIMO_ROTULO_CHECKLIST, ROTULO_CATEGORIA_MARGEM,
  type ItemChecklist, type MargensAlvo, type UsoChecklist,
} from '@gestorcell/core';
import {
  adicionarItemChecklistAcao, ajustarItemChecklistAcao, salvarMargensAlvoAcao, type EstadoChecklist, type EstadoMargens,
} from '@/lib/checklist/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';

/** Uma linha do checklist: nome, situação e os botões (ligar/desligar e, na troca, obrigatório). */
function ItemDoChecklist({ uso, item }: { uso: UsoChecklist; item: ItemChecklist }) {
  const [estado, acao, enviando] = useActionState<EstadoChecklist, FormData>(ajustarItemChecklistAcao, {});
  const fixo = uso === 'troca' && item.chave === CHAVE_CONTA_DESVINCULADA;
  const botao = (rotulo: string, ativo: boolean, obrigatorio: boolean, aria: string) => (
    <form action={acao}>
      <input type="hidden" name="uso" value={uso} />
      <input type="hidden" name="chave" value={item.chave} />
      <input type="hidden" name="ativo" value={ativo ? 'sim' : 'nao'} />
      <input type="hidden" name="obrigatorio" value={obrigatorio ? 'sim' : 'nao'} />
      <button type="submit" className={rotulo === 'Desligar' ? 'link-botao link-perigo' : 'link-botao'} disabled={enviando} aria-label={aria}>{rotulo}</button>
    </form>
  );
  return (
    <li className={item.ativo ? 'item-checklist' : 'item-checklist item-checklist-desligado'}>
      <span className="forte">{item.rotulo}{item.padrao ? null : <span className="discreto"> · da loja</span>}</span>
      <span className="item-checklist-acoes">
        {uso === 'troca' && item.ativo ? (
          <span className={item.obrigatorio ? 'selo-permitido' : 'selo-bloqueado'}>{item.obrigatorio ? 'Obrigatório' : 'Opcional'}</span>
        ) : null}
        {fixo ? <span className="discreto">sempre conferido</span> : (
          <>
            {uso === 'troca' && item.ativo
              ? botao(item.obrigatorio ? 'Tornar opcional' : 'Tornar obrigatório', true, !item.obrigatorio, `${item.obrigatorio ? 'Tornar opcional' : 'Tornar obrigatório'}: ${item.rotulo}`)
              : null}
            {botao(item.ativo ? 'Desligar' : 'Ligar', !item.ativo, item.obrigatorio, `${item.ativo ? 'Desligar' : 'Ligar'}: ${item.rotulo}`)}
          </>
        )}
      </span>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </li>
  );
}

export function ChecklistEditavel({ uso, titulo, ajuda, itens }: { uso: UsoChecklist; titulo: string; ajuda: string; itens: ItemChecklist[] }) {
  const [estado, acao, enviando] = useActionState<EstadoChecklist, FormData>(adicionarItemChecklistAcao, {});
  const [aberto, setAberto] = useState(false);
  const ligados = itens.filter((i) => i.ativo);
  const desligados = itens.filter((i) => !i.ativo);
  const id = `novo-checklist-${uso}`;
  return (
    <section className="painel" aria-labelledby={`t-checklist-${uso}`}>
      <h2 id={`t-checklist-${uso}`}>{titulo}</h2>
      <p className="discreto">{ajuda}</p>
      <ul className="lista-checklist-config" aria-label={`Itens: ${titulo}`}>
        {ligados.map((i) => <ItemDoChecklist key={i.chave} uso={uso} item={i} />)}
      </ul>
      {aberto ? (
        <Formulario action={acao} estado={estado} limparAoSalvar className="linha-acao form-novo-marcador">
          <input type="hidden" name="uso" value={uso} />
          <label htmlFor={id} className="visualmente-oculto">Novo item em {titulo}</label>
          <input id={id} name="rotulo" maxLength={MAXIMO_ROTULO_CHECKLIST} placeholder="Novo item" autoComplete="off" autoFocus />
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Adicionar'}</button>
          <button type="button" className="link-botao" onClick={() => setAberto(false)}>Fechar</button>
        </Formulario>
      ) : (
        <p><button type="button" className="pilula pilula-adicionar" onClick={() => setAberto(true)} aria-label={`Adicionar item em ${titulo}`}>+ Adicionar item</button></p>
      )}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
      {desligados.length ? (
        <details className="desativados-lista">
          <summary className="link-acao">Desligados ({desligados.length})</summary>
          <ul className="lista-checklist-config">{desligados.map((i) => <ItemDoChecklist key={i.chave} uso={uso} item={i} />)}</ul>
        </details>
      ) : null}
    </section>
  );
}

const paraTexto = (bps: number) => (bps % 100 === 0 ? String(bps / 100) : (bps / 100).toFixed(2).replace(/0$/, '').replace('.', ','));

export function FormularioMargens({ margens }: { margens: MargensAlvo }) {
  const [estado, acao, enviando] = useActionState<EstadoMargens, FormData>(salvarMargensAlvoAcao, {});
  return (
    <Formulario action={acao} estado={estado}>
      <div className="grade-campos grade-margens">
        {CATEGORIAS_MARGEM.map((c) => (
          <div key={c} className="campo">
            <label htmlFor={`margem-${c}`}>{ROTULO_CATEGORIA_MARGEM[c]} (%)</label>
            <input id={`margem-${c}`} name={c} inputMode="decimal" defaultValue={paraTexto(margens[c])} maxLength={6}
              aria-invalid={estado.erros?.[c] ? true : undefined} />
            {estado.erros?.[c] ? <p className="erro">{estado.erros[c]}</p> : null}
          </div>
        ))}
      </div>
      <div className="linha-acao">
        <button type="submit" className="botao-principal botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar margens'}</button>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      {estado.ok ? <p className="aviso-ok" role="status">{estado.ok}</p> : null}
    </Formulario>
  );
}
