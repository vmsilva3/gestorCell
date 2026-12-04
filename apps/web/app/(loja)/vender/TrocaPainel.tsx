'use client';

import { useEffect, useRef } from 'react';
import { formatarPercentual } from '@/lib/formato.ts';
import { formatarReais, precoDaTroca, termoDaTroca, type ItemChecklist } from '@gestorcell/core';
import { identificacaoDaTroca } from '@/lib/vendas/pdv-regras.ts';

export interface Troca {
  modeloTexto: string;
  imei: string;
  condicao: 'seminovo' | 'usado';
  bateria: string;
  valorTexto: string;
  checklist: Record<string, boolean>;
  observacao: string;
}

interface Props {
  troca: Troca;
  mudar: (t: Troca) => void;
  /** Valor em centavos já lido do texto (null se ainda não dá para ler). */
  valor: number | null;
  modelos: { id: string; rotulo: string }[];
  loja: string;
  cliente: string | null;
  cpf: string;
  mudarCpf: (v: string) => void;
  erro: string;
  confirmar: () => void;
  cancelar: () => void;
  /** Itens ativos do checklist da troca da loja. */
  itens: readonly ItemChecklist[];
  /** Margens-alvo de seminovo e usado (Configurações): preço sugerido do aparelho. */
  margens: { seminovo: number; usado: number };
}

const LACUNA = '____________________';

/** Aparelho na troca (protótipo: TrocaTermo): avaliação, valor e termo, sem sair da venda. */
export function TrocaPainel({ troca, mudar, valor, modelos, loja, cliente, cpf, mudarCpf, erro, confirmar, cancelar, itens, margens }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const ident = troca.imei.trim() ? identificacaoDaTroca(troca.imei) : '';
  const termo = termoDaTroca({
    loja,
    cliente: cliente ?? LACUNA,
    documento: cpf.trim() || null,
    aparelho: troca.modeloTexto.trim() || LACUNA,
    identificacao: ident ? (/^\d{2} \d{6} \d{6} \d$/.test(ident) ? `IMEI ${ident.replace(/ /g, '')}` : `série ${ident}`) : LACUNA,
    valor: valor ?? 0,
  });

  const sugerido = valor && valor > 0 ? precoDaTroca(valor, troca.condicao, margens) : null;
  const condicao = troca.condicao === 'seminovo' ? 'seminovos' : 'usados';

  return (
    <dialog ref={ref} className="painel-troca" aria-labelledby="t-painel-troca" onCancel={(e) => { e.preventDefault(); cancelar(); }}>
      <div className="painel-troca-topo">
        <div>
          <h2 id="t-painel-troca">Aparelho na troca</h2>
          <p className="discreto">Avaliação do aparelho que o cliente deixa como parte do pagamento, sem sair da venda.</p>
        </div>
        <button type="button" className="fechar-painel" aria-label="Fechar e voltar para a venda" onClick={cancelar}>×</button>
      </div>

      <section aria-labelledby="t-avaliacao" className="secao-troca">
        <h3 id="t-avaliacao">Avaliação</h3>
        <datalist id="modelos-troca">{modelos.map((m) => <option key={m.id} value={m.rotulo} />)}</datalist>
        <div className="campos-troca">
          <div className="campo">
            <label htmlFor="troca-modelo">Modelo</label>
            <input id="troca-modelo" list="modelos-troca" autoComplete="off" value={troca.modeloTexto} placeholder="iPhone 11 64 GB Preto"
              onChange={(e) => mudar({ ...troca, modeloTexto: e.target.value })} />
            <span className="ajuda">Escolha na lista do catálogo</span>
          </div>
          <div className="campo">
            <label htmlFor="troca-imei">IMEI ou número de série</label>
            <input id="troca-imei" autoComplete="off" value={troca.imei} className="numero" onChange={(e) => mudar({ ...troca, imei: e.target.value })} />
            <span className="ajuda">Digite *#06# no aparelho</span>
          </div>
          <div className="campo">
            <label htmlFor="troca-bateria">Bateria (%)</label>
            <input id="troca-bateria" inputMode="numeric" value={troca.bateria} onChange={(e) => mudar({ ...troca, bateria: e.target.value })} />
            <span className="ajuda">Ajustes › Bateria</span>
          </div>
          <div className="campo">
            <label htmlFor="troca-condicao">Condição</label>
            <select id="troca-condicao" value={troca.condicao} onChange={(e) => mudar({ ...troca, condicao: e.target.value as Troca['condicao'] })}>
              <option value="seminovo">Seminovo</option>
              <option value="usado">Usado</option>
            </select>
          </div>
        </div>
        <div className="campo">
          <span className="rotulo-campo" id="t-checklist">Checklist (marque o que está ok)</span>
          <div className="pilulas-troca" role="group" aria-labelledby="t-checklist">
            {itens.map((i) => {
              const ok = troca.checklist[i.chave] === true;
              return (
                <button key={i.chave} type="button" aria-pressed={ok} className="pilula-troca"
                  onClick={() => mudar({ ...troca, checklist: { ...troca.checklist, [i.chave]: !ok } })}>
                  {ok ? <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg> : null}
                  {i.rotulo}{i.obrigatorio ? ' (obrigatório)' : ''}
                </button>
              );
            })}
          </div>
        </div>
        <div className="campo">
          <label htmlFor="troca-obs">Observação da avaliação</label>
          <input id="troca-obs" maxLength={300} value={troca.observacao} onChange={(e) => mudar({ ...troca, observacao: e.target.value })} placeholder="Riscos na lateral, sem caixa…" />
        </div>
      </section>

      <section aria-labelledby="t-valor-troca" className="secao-troca">
        <h3 id="t-valor-troca">Valor da troca</h3>
        <div className="campo">
          <label htmlFor="troca-valor">Valor da troca (R$)</label>
          <input id="troca-valor" inputMode="decimal" className="numero" value={troca.valorTexto} onChange={(e) => mudar({ ...troca, valorTexto: e.target.value })} />
        </div>
        <div className="total-troca"><span>Valor da troca</span><strong className="numero">{formatarReais(valor ?? 0)}</strong></div>
        <p className="nota-troca">
          O aparelho entra no estoque como <b>Em revisão</b>, com custo de {formatarReais(valor ?? 0)}
          {sugerido !== null ? <> e preço sugerido de {formatarReais(sugerido)} pela margem-alvo de {condicao} ({formatarPercentual(margens[troca.condicao])})</> : null}.
          {' '}O preço muda na ficha, na revisão; as fotos também vão na ficha, depois da venda.
        </p>
      </section>

      <section aria-labelledby="t-termo-troca" className="secao-troca">
        <h3 id="t-termo-troca">Termo de responsabilidade</h3>
        <div className="termo-troca">
          <p className="forte">Termo de responsabilidade de aparelho usado</p>
          {termo.map((p, n) => <p key={n}>{p}</p>)}
        </div>
        <div className="campo">
          <label htmlFor="cpf-cliente">CPF do cliente (vai no termo da troca)</label>
          <input id="cpf-cliente" inputMode="numeric" value={cpf} onChange={(e) => mudarCpf(e.target.value)} placeholder="000.000.000-00" />
          <span className="ajuda">{cliente ? 'O CPF fica no cadastro do cliente.' : 'Escolha o cliente na venda: o nome dele vai no termo.'}</span>
        </div>
        <p className="termo-com-recibo">
          <span aria-hidden="true" className="marca-termo"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg></span>
          O termo sai impresso junto com o recibo da venda, para o cliente assinar.
        </p>
      </section>

      <div className="painel-troca-rodape">
        {erro ? <p className="erro" role="alert">{erro}</p> : null}
        <button type="button" className="botao-neutro" onClick={cancelar}>Cancelar</button>
        <button type="button" className="botao-principal" onClick={confirmar}>
          {valor && valor > 0 ? `Confirmar troca de ${formatarReais(valor)}` : 'Confirmar troca'}
        </button>
      </div>
    </dialog>
  );
}
