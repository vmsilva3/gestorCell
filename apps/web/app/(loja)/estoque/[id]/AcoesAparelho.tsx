'use client';

import { useActionState, useState } from 'react';
import { ROTULO_STATUS, type StatusItem } from '@gestorcell/core';
import { alterarPrecoAcao, darBaixaAcao, mudarSituacaoAcao, type EstadoAcao } from '@/lib/aparelho/acoes.ts';
import { Formulario } from '@/components/Formulario.tsx';

function Retorno({ estado }: { estado: EstadoAcao }) {
  if (estado.erro) return <p className="erro" role="alert">{estado.erro}</p>;
  if (estado.ok) return <p className="aviso-ok" role="status">{estado.ok}</p>;
  return null;
}

export function MudarSituacao({ id, opcoes }: { id: string; opcoes: StatusItem[] }) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(mudarSituacaoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao">
      <input type="hidden" name="id" value={id} />
      <div className="campo">
        <label htmlFor="para">Mudar situação para</label>
        <div className="linha-acao">
          <select id="para" name="para" defaultValue={opcoes[0]}>
            {opcoes.map((s) => <option key={s} value={s}>{ROTULO_STATUS[s]}</option>)}
          </select>
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Mudar'}</button>
        </div>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}

export function AlterarPreco({ id, atual }: { id: string; atual: string }) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(alterarPrecoAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao">
      <input type="hidden" name="id" value={id} />
      <div className="campo">
        <label htmlFor="preco">Preço de venda (R$)</label>
        <div className="linha-acao">
          <input id="preco" name="preco" inputMode="decimal" defaultValue={atual} placeholder="Sem preço" className="numero" aria-describedby="preco-ajuda" />
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar preço'}</button>
        </div>
        <p id="preco-ajuda" className="ajuda">Deixe vazio para ficar sem preço.</p>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}

export function DarBaixa({ id, motivos }: { id: string; motivos: string[] }) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(darBaixaAcao, {});
  const [aberto, setAberto] = useState(false);
  if (!aberto && !estado.erro) {
    return <button type="button" className="botao-neutro botao-pequeno" onClick={() => setAberto(true)}>Dar baixa (saiu sem venda)</button>;
  }
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao">
      <input type="hidden" name="id" value={id} />
      <fieldset className="campo">
        <legend>Motivo da baixa</legend>
        {motivos.map((m) => (
          <label key={m} className="opcao"><input type="radio" name="motivo" value={m} required /> {m}</label>
        ))}
      </fieldset>
      <div className="campo">
        <label htmlFor="observacao">Observação</label>
        <input id="observacao" name="observacao" maxLength={300} placeholder="Ex.: caiu na bancada, tela sem conserto" />
      </div>
      <p className="ajuda">A baixa não pode ser desfeita: o aparelho sai do estoque e fica no histórico.</p>
      <div className="linha-acao">
        <button type="submit" className="botao-perigo botao-pequeno" disabled={enviando}>{enviando ? 'Registrando…' : 'Registrar baixa'}</button>
        <button type="button" className="botao-neutro botao-pequeno" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}
