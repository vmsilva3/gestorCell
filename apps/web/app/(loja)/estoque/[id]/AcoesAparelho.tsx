'use client';

import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { ROTULO_STATUS, type StatusItem } from '@gestorcell/core';
import { alterarPrecoAcao, darBaixaAcao, estornarBaixaAcao, informarImeiAcao, marcadorAcao, mudarSituacaoAcao, type EstadoAcao } from '@/lib/aparelho/acoes.ts';
import { mostrarAviso } from '@/components/AvisoFeito.tsx';
import { Confirmar } from '@/components/Confirmar.tsx';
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
  // preço de antes do envio, para o Desfazer
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    if (!estado.ok || anterior.current === null) return;
    const volta = anterior.current;
    anterior.current = null;
    mostrarAviso({
      mensagem: `Preço salvo: ${atual ? `R$ ${atual}` : 'sem preço'}.`,
      desfazer: volta === atual ? undefined : () => {
        const dados = new FormData();
        dados.set('id', id);
        dados.set('preco', volta);
        startTransition(async () => {
          const r = await alterarPrecoAcao({}, dados);
          mostrarAviso({ mensagem: r.erro ?? `Preço anterior de volta: ${volta ? `R$ ${volta}` : 'sem preço'}.` });
        });
      },
    });
  }, [estado, atual, id]);
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao" antesDeEnviar={() => { anterior.current = atual; }}>
      <input type="hidden" name="id" value={id} />
      <div className="campo">
        <label htmlFor="preco">Preço de venda (R$)</label>
        <div className="linha-acao">
          <input key={atual} id="preco" name="preco" inputMode="decimal" defaultValue={atual} placeholder="Sem preço" className="numero" aria-describedby="preco-ajuda" />
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar preço'}</button>
        </div>
        <p id="preco-ajuda" className="ajuda">Deixe vazio para ficar sem preço.</p>
      </div>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </Formulario>
  );
}

/** Baixa de estoque (aparelho que saiu sem venda), como no protótipo: motivo em pílulas e observação. */
export function DarBaixa({ id, motivos, aparelho, custo }: { id: string; motivos: string[]; aparelho: string; custo: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(darBaixaAcao, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda form-baixa">
      <input type="hidden" name="id" value={id} />
      <fieldset className="campo">
        <legend>Motivo da baixa</legend>
        <div className="pilulas-escolha">
          {motivos.map((m) => (
            <label key={m} className="pilula pilula-radio"><input type="radio" name="motivo" value={m} required className="visualmente-oculto" />{m}</label>
          ))}
        </div>
      </fieldset>
      <div className="campo">
        <label htmlFor="observacao">Observação</label>
        <input id="observacao" name="observacao" maxLength={300} placeholder="Ex.: caiu na bancada, tela sem conserto" />
      </div>
      <div className="linha-acao">
        <Confirmar rotulo="Registrar baixa" titulo="Registrar a baixa deste aparelho?" classeBotao="botao-neutro" enviando={enviando} textoEnviando="Registrando…">
          <p>{aparelho} sai do estoque{custo ? ` e o custo de ${custo} entra como perda no mês` : ''}. Fica no histórico e no relatório de baixas.</p>
          <p>Se for engano, só quem pode estornar a baixa (por padrão, o Dono) devolve o aparelho ao estoque.</p>
        </Confirmar>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}

/** Estorno da baixa feita por engano: motivo e confirmação; o aparelho volta "Em revisão". */
export function EstornarBaixa({ id, aparelho }: { id: string; aparelho: string }) {
  // o quadro some quando o aparelho sai da baixa: o aviso aparece por cima da ficha
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(async (anterior, dados) => {
    const r = await estornarBaixaAcao(anterior, dados);
    if (r.ok) mostrarAviso({ mensagem: r.ok });
    return r;
  }, {});
  return (
    <Formulario action={acao} estado={estado} className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={id} />
      <div className="campo">
        <label htmlFor="motivo-estorno">Motivo do estorno</label>
        <textarea id="motivo-estorno" name="motivo" required maxLength={300} placeholder="Ex.: aparelho achado no balcão, baixa por engano" />
      </div>
      <div className="linha-acao">
        <Confirmar rotulo="Estornar baixa" titulo="Estornar a baixa deste aparelho?" classeBotao="botao-neutro" enviando={enviando} textoEnviando="Estornando…">
          <p>{aparelho} volta ao estoque como &quot;Em revisão&quot;. A baixa e o estorno ficam no histórico com o seu nome.</p>
        </Confirmar>
      </div>
      <Retorno estado={estado} />
    </Formulario>
  );
}

/** "Etiquetas da loja" do protótipo: marcadores livres do aparelho. */
export function Marcadores({ id, marcadores, sugestoes, podeEditar }: { id: string; marcadores: string[]; sugestoes: string[]; podeEditar: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(marcadorAcao, {});
  const [aberto, setAberto] = useState(false);
  return (
    <div className="marcadores">
      <ul className="pilulas-escolha" aria-label="Marcadores do aparelho">
        {marcadores.map((m) => (
          <li key={m} className="pilula pilula-marcador">
            {m}
            {podeEditar ? (
              <Formulario action={acao} estado={estado} className="form-marcador">
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="op" value="tirar" />
                <input type="hidden" name="marcador" value={m} />
                <button type="submit" className="tirar-marcador" disabled={enviando} aria-label={`Tirar o marcador ${m}`}>×</button>
              </Formulario>
            ) : null}
          </li>
        ))}
        {marcadores.length === 0 && !podeEditar ? <li className="discreto">Nenhum marcador.</li> : null}
        {podeEditar && !aberto ? <li><button type="button" className="pilula pilula-adicionar" onClick={() => setAberto(true)}>+ Adicionar</button></li> : null}
      </ul>
      {podeEditar && aberto ? (
        <Formulario action={acao} estado={estado} limparAoSalvar className="linha-acao form-novo-marcador">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="op" value="incluir" />
          <label htmlFor="novo-marcador" className="visualmente-oculto">Novo marcador</label>
          <datalist id="marcadores-loja">{sugestoes.filter((x) => !marcadores.includes(x)).map((x) => <option key={x} value={x} />)}</datalist>
          <input id="novo-marcador" name="marcador" list="marcadores-loja" maxLength={30} autoComplete="off" placeholder="Ex.: Bateria trocada" autoFocus />
          <button type="submit" className="botao-neutro botao-pequeno" disabled={enviando}>{enviando ? 'Salvando…' : 'Incluir'}</button>
          <button type="button" className="link-botao" onClick={() => setAberto(false)}>Fechar</button>
        </Formulario>
      ) : null}
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
    </div>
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
