'use client';

import { useActionState, useState, useTransition } from 'react';
import { ROTULO_STATUS, type StatusItem } from '@gestorcell/core';
import { alterarPrecoAcao, darBaixaAcao, informarImeiAcao, mudarSituacaoAcao, type EstadoAcao } from '@/lib/aparelho/acoes.ts';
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

/** Aparelho com IMEI pendente: informar o IMEI (ou a série) pela ficha. */
export function InformarImei({ id }: { id: string }) {
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, iniciar] = useTransition();
  function salvar() {
    const t = texto.trim();
    const pareceImei = /^[\d\s.-]{14,}$/.test(t);
    iniciar(async () => {
      const r = await informarImeiAcao(id, pareceImei ? t : '', pareceImei ? '' : t);
      if (!r.ok) setErro(r.erro);
    });
  }
  return (
    <section className="painel aviso pedir-imei" aria-labelledby="t-informar-imei">
      <h2 id="t-informar-imei">IMEI pendente</h2>
      <p>Este aparelho entrou sem IMEI. Informe antes de vender: no aparelho, disque *#06#; ou bipe o código da caixa.</p>
      <div className="linha-acao">
        <label htmlFor="informar-imei" className="visualmente-oculto">IMEI do aparelho (ou número de série)</label>
        <input id="informar-imei" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" className="numero"
          placeholder="IMEI ou número de série" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } }} />
        <button type="button" className="botao-principal botao-pequeno" disabled={salvando || !texto.trim()} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar IMEI'}</button>
      </div>
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
    </section>
  );
}
