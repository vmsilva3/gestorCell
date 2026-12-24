'use client';

import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import {
  DESCRICAO_CUSTO_MAXIMA, ErroDominio, formatarReais, lerCustoVenda, lerReais, ROTULO_CUSTO_VENDA, TIPOS_CUSTO_VENDA,
  type ContaDoCusto, type CustoVenda, type TipoCustoVenda,
} from '@gestorcell/core';
import { contasParaCustoAcao } from '@/lib/vendas/acoes.ts';
import type { ContaParaCusto } from '@/lib/vendas/custos.ts';

const ROTULO_CONTA: Record<ContaDoCusto, string> = { ligar: 'Já lancei a conta', criar: 'Criar conta', nenhuma: 'Sem conta' };
const semCifrao = (c: number) => formatarReais(c).replace('R$ ', '');

interface Props {
  /** Pode ligar ou criar conta a pagar; sem isso, só "Sem conta". */
  podeLancarConta: boolean;
  online?: boolean;
  /** Custos já postos nesta venda e ainda não gravados: descontam do que sobra da conta. */
  lancados?: readonly CustoVenda[];
  /** Devolve a mensagem de erro, ou null quando deu certo. */
  adicionar: (c: CustoVenda) => Promise<string | null> | string | null;
  cancelar: () => void;
}

/** "Novo custo": brinde ou frete que a loja paga (Vender e ficha da venda). */
export function FormularioCusto({ podeLancarConta, online = true, lancados = [], adicionar, cancelar }: Props) {
  const id = useId();
  const [tipo, setTipo] = useState<TipoCustoVenda>('brinde');
  const [descricao, setDescricao] = useState('');
  const [valorTexto, setValorTexto] = useState('');
  const [conta, setConta] = useState<ContaDoCusto>(podeLancarConta ? 'ligar' : 'nenhuma');
  const [lancamentoId, setLancamentoId] = useState<string | null>(null);
  const [contas, setContas] = useState<ContaParaCusto[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!podeLancarConta || !online) return;
    let vale = true;
    contasParaCustoAcao().then((cs) => { if (vale) { setContas(cs); setFalhou(false); } }, () => { if (vale) setFalhou(true); });
    return () => { vale = false; };
  }, [podeLancarConta, online]);

  const opcoes = (contas ?? []).flatMap((c) => {
    const livre = c.livre - lancados.reduce((a, l) => a + (l.lancamentoId === c.id ? l.valor : 0), 0);
    return livre > 0 ? [{ ...c, livre }] : [];
  });

  function escolherConta(c: ContaParaCusto) {
    setLancamentoId(c.id);
    setDescricao(c.descricao.slice(0, DESCRICAO_CUSTO_MAXIMA).trim());
    setValorTexto(semCifrao(c.livre));
    setErro('');
  }

  async function confirmar() {
    if (enviando) return;
    setErro('');
    let custo: CustoVenda;
    try {
      if (conta === 'ligar' && !lancamentoId) throw new ErroDominio('CUSTO_SEM_CONTA', 'Escolha a conta já lançada.');
      custo = lerCustoVenda({ tipo, descricao, valor: valorTexto.trim() ? lerReais(valorTexto) : 0, conta, lancamentoId });
      const escolhida = conta === 'ligar' ? opcoes.find((c) => c.id === lancamentoId) : undefined;
      if (escolhida && custo.valor > escolhida.livre) throw new ErroDominio('CUSTO_MAIOR_QUE_CONTA', `O custo passa do valor que sobra nesta conta (${formatarReais(escolhida.livre)}).`);
    } catch (e) {
      if (e instanceof ErroDominio) { setErro(e.message); return; }
      throw e;
    }
    setEnviando(true);
    try {
      const falha = await adicionar(custo);
      if (falha) setErro(falha);
    } catch {
      setErro('Não foi possível salvar o custo. Confira a internet e tente de novo.');
    } finally {
      setEnviando(false);
    }
  }
  const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); void confirmar(); } };

  return (
    <div className="novo-custo" role="group" aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`}>Novo custo</h3>
      <div role="group" aria-label="Tipo de custo" className="filtros-situacao">
        {TIPOS_CUSTO_VENDA.map((t) => (
          <button key={t} type="button" aria-pressed={tipo === t} className="pilula" onClick={() => setTipo(t)}>{ROTULO_CUSTO_VENDA[t]}</button>
        ))}
      </div>
      <div className="campos-custo">
        <div className="campo">
          <label htmlFor={`${id}-d`}>Descrição</label>
          <input id={`${id}-d`} value={descricao} maxLength={DESCRICAO_CUSTO_MAXIMA} autoFocus autoComplete="off" onChange={(e) => setDescricao(e.target.value)} onKeyDown={aoTeclar} />
        </div>
        <div className="campo">
          <label htmlFor={`${id}-v`}>Valor (R$)</label>
          <input id={`${id}-v`} value={valorTexto} inputMode="decimal" autoComplete="off" className="numero" onChange={(e) => setValorTexto(e.target.value)} onKeyDown={aoTeclar} />
        </div>
      </div>
      {podeLancarConta ? (
        <div className="conta-custo">
          <p className="rotulo-custo" id={`${id}-c`}>Contas a pagar</p>
          <div role="group" aria-labelledby={`${id}-c`} className="filtros-situacao">
            {(['ligar', 'criar', 'nenhuma'] as const).map((c) => (
              <button key={c} type="button" aria-pressed={conta === c} className="pilula" onClick={() => { setConta(c); setLancamentoId(null); setErro(''); }}>{ROTULO_CONTA[c]}</button>
            ))}
          </div>
        </div>
      ) : null}
      {conta === 'ligar' ? (
        !online ? <p className="ajuda">Sem internet não dá para ver as contas. Use &quot;Criar conta&quot; ou &quot;Sem conta&quot;.</p>
          : falhou ? <p className="erro" role="alert">Não foi possível carregar as contas. Feche e abra de novo.</p>
            : contas === null ? <p className="ajuda" role="status">Carregando as contas…</p>
              : opcoes.length === 0 ? <p className="ajuda">Nenhuma conta a pagar recente. Use &quot;Criar conta&quot;.</p>
                : (
                  <>
                    <p className="ajuda">Escolha a conta. O valor vem dela.</p>
                    <ul className="contas-custo">
                      {opcoes.map((c) => (
                        <li key={c.id}>
                          <button type="button" aria-pressed={lancamentoId === c.id} onClick={() => escolherConta(c)}>
                            <span><span className="forte">{c.descricao}</span><span className="discreto">{c.pessoa ? `${c.pessoa} · ` : ''}vence {c.vencimento}</span></span>
                            <span className="numero">{formatarReais(c.livre)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )
      ) : (
        <p className="ajuda">{conta === 'criar'
          ? 'Cria em Contas a pagar com vencimento hoje. Dá para mudar a data depois.'
          : 'Só baixa o lucro desta venda. Use se o valor não vai passar pelo Financeiro.'}</p>
      )}
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      <div className="linha-acao">
        <button type="button" className="botao-principal botao-pequeno" disabled={enviando} onClick={() => { void confirmar(); }}>{enviando ? 'Salvando…' : 'Adicionar custo'}</button>
        <button type="button" className="botao-neutro botao-pequeno" onClick={cancelar}>Cancelar</button>
      </div>
    </div>
  );
}
