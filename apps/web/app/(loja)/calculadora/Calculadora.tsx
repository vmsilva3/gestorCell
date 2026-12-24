'use client';

import { useMemo, useState } from 'react';
import {
  ErroDominio, formatarPercentualBps, formatarReais, lerReais, mensagemSimulacao, rotuloLinhaSimulacao, simularCobrancaCom, textoParcelas,
  type LinhaSimulacao,
} from '@gestorcell/core';

export interface MaqCalculadora {
  id: string; nome: string; debitoBps: number; creditoBps: number[]; padrao: boolean;
  prazoDebitoDias: number; prazoCreditoDias: number;
}

/** O que o "Usar na venda" leva de volta ao Vender. */
export interface EscolhaCalculadora {
  maquininhaId: string;
  forma: 'debito' | 'credito';
  parcelas: number;
  /** O valor digitado (o que a loja quer receber, ou o que o cliente paga sem repasse). */
  valor: number;
  /** Total a cobrar do cliente nessa forma. */
  bruto: number;
  repassar: boolean;
}

interface Props {
  maquininhas: MaqCalculadora[];
  verLiquido: boolean;
  /** Valor já preenchido (no Vender: o que falta pagar), em centavos. */
  valorInicial?: number | null;
  /** O que está sendo vendido, para a mensagem ao cliente. */
  descricao?: string | null;
  /** Só no Vender: o botão "Usar na venda". */
  usar?: { aplicar: (e: EscolhaCalculadora) => void; /** Repassar no débito muda o preço do item: só quem pode mudar preço. */ podeRepassar: boolean; motivo?: string };
}

const reais = (c: number) => formatarReais(c).replace('R$ ', '');
const chaveDa = (l: Pick<LinhaSimulacao, 'forma' | 'parcelas'>) => `${l.forma}-${l.parcelas}`;
function previsao(dias: number): string {
  if (dias === 0) return 'no mesmo dia';
  return dias === 1 ? 'em 1 dia' : `em ${dias} dias`;
}

/** Calculadora de cobrança (protótipo: Calculadora). A conta é do core, feita aqui mesmo no navegador. */
export function Calculadora({ maquininhas, verLiquido, valorInicial = null, descricao = null, usar }: Props) {
  const [valor, setValor] = useState(valorInicial && valorInicial > 0 ? reais(valorInicial) : '');
  const [maqId, setMaqId] = useState(maquininhas.find((m) => m.padrao)?.id ?? maquininhas[0]?.id ?? '');
  const [repassar, setRepassar] = useState(true);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const maq = maquininhas.find((m) => m.id === maqId);

  const r = useMemo(() => {
    if (!valor.trim() || !maq) return null;
    try {
      const centavos = lerReais(valor);
      if (centavos <= 0) return { erro: 'Digite um valor maior que zero.' };
      return { centavos, linhas: simularCobrancaCom(centavos, { debitoBps: maq.debitoBps, creditoBps: maq.creditoBps }, repassar) };
    } catch (e) {
      if (e instanceof ErroDominio) return { erro: e.message };
      throw e;
    }
  }, [valor, maq, repassar]);

  const linhas = r && 'linhas' in r ? r.linhas : null;
  // Começa no crédito em 10x (ou na maior parcela que a maquininha tem), como no protótipo.
  const padraoSel = linhas ? chaveDa(linhas[Math.min(10, linhas.length - 1)]!) : null;
  const sel = linhas ? (linhas.find((l) => chaveDa(l) === escolhida) ?? linhas.find((l) => chaveDa(l) === padraoSel)!) : null;
  const msg = sel && r && 'centavos' in r
    ? mensagemSimulacao({ descricao, linha: sel, aVista: repassar ? r.centavos : null, formatar: formatarReais })
    : '';
  // no crédito, "Usar na venda" marca a caixinha do Vender, que todo mundo que vende pode usar
  const bloqueioUsar = !usar ? '' : usar.motivo ?? (repassar && sel?.forma === 'debito' && !usar.podeRepassar
    ? 'No débito, repassar a taxa sobe o preço do item, e o seu perfil não pode mudar preço. Peça a quem pode, ou escolha "Não, a loja absorve".'
    : '');

  async function copiar() {
    if (!msg) return;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="calculadora">
      <section className="secao-troca" aria-labelledby="t-simulacao">
        <h3 id="t-simulacao">Simulação</h3>
        <div className="campos-calculadora">
          <div className="campo">
            <label htmlFor="quero-receber">{repassar ? 'Quero receber (líquido)' : 'Cliente paga'}</label>
            <input id="quero-receber" inputMode="decimal" placeholder="3.000,00" value={valor} autoFocus className="numero"
              onChange={(e) => { setValor(e.target.value); setCopiado(false); }} />
            <span className="ajuda">{repassar ? 'Valor à vista do aparelho' : 'O cliente paga isso; a taxa sai do que a loja recebe'}</span>
          </div>
          {maquininhas.length > 1 ? (
            <div className="campo">
              <span className="rotulo-campo" id="r-maquininha">Maquininha</span>
              <div role="group" aria-labelledby="r-maquininha" className="pilulas-troca">
                {maquininhas.map((m) => (
                  <button key={m.id} type="button" className="botao-maquininha" aria-pressed={m.id === maqId} onClick={() => { setMaqId(m.id); setEscolhida(null); }}>{m.nome}</button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="campo">
            <span className="rotulo-campo" id="r-repassar">Repassar a taxa?</span>
            <button type="button" className="botao-repassar" aria-describedby="r-repassar" aria-pressed={repassar} onClick={() => { setRepassar((x) => !x); setCopiado(false); }}>
              {repassar ? 'Sim, o cliente paga a taxa' : 'Não, a loja absorve a taxa'}
            </button>
          </div>
        </div>

        {r && 'erro' in r ? <p className="erro" role="alert">{r.erro}</p> : null}
        {linhas ? (
          <div className="tabela-rolavel">
            <table className="tabela tabela-calculadora">
              <thead>
                <tr>
                  <th scope="col">Forma</th>
                  {verLiquido ? <th scope="col" className="direita">Taxa</th> : null}
                  <th scope="col" className="direita">Cobrar</th>
                  <th scope="col" className="direita">Parcelas</th>
                  {verLiquido ? <th scope="col" className="direita">Loja recebe</th> : null}
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => {
                  const ativa = sel !== null && chaveDa(l) === chaveDa(sel);
                  return (
                    <tr key={chaveDa(l)} className={ativa ? 'linha-escolhida' : undefined} onClick={() => setEscolhida(chaveDa(l))}>
                      <td data-rotulo="Forma">
                        <button type="button" className="link-botao botao-forma" aria-pressed={ativa} onClick={(e) => { e.stopPropagation(); setEscolhida(chaveDa(l)); }}>
                          {rotuloLinhaSimulacao(l)}
                        </button>
                      </td>
                      {verLiquido ? <td data-rotulo="Taxa" className="direita numero discreto">{formatarPercentualBps(l.bps)}%</td> : null}
                      <td data-rotulo="Cobrar" className="direita numero">{formatarReais(l.cobranca.bruto)}</td>
                      <td data-rotulo="Parcelas" className="direita numero">{textoParcelas(l.cobranca, formatarReais) ?? '—'}</td>
                      {verLiquido ? <td data-rotulo="Loja recebe" className="direita numero">{formatarReais(l.cobranca.liquido)}</td> : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {sel && maq ? (
        <section className="secao-troca forma-escolhida" aria-labelledby="t-forma-escolhida">
          <h3 id="t-forma-escolhida">Forma escolhida</h3>
          <span className="discreto">{rotuloLinhaSimulacao(sel)}{maquininhas.length > 1 ? ` · ${maq.nome}` : ''}</span>
          <strong className="numero valor-escolhido">{formatarReais(sel.cobranca.bruto)}</strong>
          {textoParcelas(sel.cobranca, formatarReais) ? <span className="numero">{textoParcelas(sel.cobranca, formatarReais)}</span> : null}
          <dl className="resumo-escolhida">
            {verLiquido ? <><dt>A loja recebe</dt><dd className="numero">{formatarReais(sel.cobranca.liquido)}</dd></> : null}
            <dt>Previsão de entrada</dt>
            <dd>{previsao(sel.forma === 'debito' ? maq.prazoDebitoDias : maq.prazoCreditoDias)}</dd>
          </dl>
          <hr className="divisor" />
          <span className="rotulo-campo">Mensagem para o cliente</span>
          <p className="mensagem-cliente">{msg}</p>
        </section>
      ) : null}

      <div className="painel-troca-rodape rodape-calculadora">
        <span className="ajuda" role="status" aria-live="polite">{copiado ? 'Copiado. Cole na conversa do cliente.' : ''}</span>
        {bloqueioUsar && sel ? <p className="ajuda">{bloqueioUsar}</p> : null}
        <button type="button" className="botao-neutro" disabled={!msg} onClick={() => { void copiar(); }}>Copiar mensagem</button>
        {usar ? (
          <button type="button" className="botao-principal" disabled={!sel || !maq || Boolean(bloqueioUsar)}
            onClick={() => {
              if (!sel || !maq || !r || !('centavos' in r)) return;
              usar.aplicar({ maquininhaId: maq.id, forma: sel.forma, parcelas: sel.parcelas, valor: r.centavos, bruto: sel.cobranca.bruto, repassar });
            }}>
            Usar na venda
          </button>
        ) : null}
      </div>
    </div>
  );
}
