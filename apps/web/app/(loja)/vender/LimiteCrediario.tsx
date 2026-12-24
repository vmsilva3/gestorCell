'use client';

import { useEffect, useState, useTransition } from 'react';
import { ErroDominio, formatarReais, lerReais, usoDoLimite } from '@gestorcell/core';
import { definirLimiteNaVendaAcao, limiteNaVendaAcao } from '@/lib/financeiro/acoes.ts';
import type { LimiteNaVenda } from '@/lib/financeiro/crediario.ts';
import { ehFaltaDeConexao } from '@/lib/vendas/sem-internet.ts';

// sem a permissão de definir, a tela só conhece o disponível: a conta é a mesma, com ele no lugar do limite
const contaDe = (l: LimiteNaVenda) => l.valores ?? { limite: l.disponivel, devendo: 0 };

/**
 * Limite do cliente escolhido no crediário. Enquanto não souber o limite
 * (carregando, sem internet ou erro) a venda não trava: o banco confere ao finalizar.
 */
export function useLimiteCrediario(clienteId: string | null, online: boolean) {
  const [lido, setLido] = useState<{ clienteId: string; limite: LimiteNaVenda | null } | null>(null);
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (!clienteId || !online) return;
    let vale = true;
    limiteNaVendaAcao(clienteId)
      .then((r) => { if (vale) setLido({ clienteId, limite: r.ok ? r.limite : null }); })
      .catch((e) => { if (!ehFaltaDeConexao(e)) console.error(e); if (vale) setLido({ clienteId, limite: null }); });
    return () => { vale = false; };
  }, [clienteId, online, rodada]);

  const atual = online && clienteId && lido?.clienteId === clienteId ? lido : null;
  const limite = atual?.limite ?? null;
  return {
    limite,
    falhou: atual !== null && atual.limite === null,
    conferir: () => setRodada((n) => n + 1),
    mudar: (id: string, novo: LimiteNaVenda) => setLido({ clienteId: id, limite: novo }),
    naoCobre: (uso: number) => limite !== null && !usoDoLimite({ ...contaDe(limite), uso }).cobre,
  };
}

function lerLimite(t: string): number | null {
  if (!t.trim()) return null;
  try { return lerReais(t); } catch (e) { if (e instanceof ErroDominio) return null; throw e; }
}

/** Quadro do crediário no pagamento: quanto o cliente tem, quanto a venda usa e, para quem pode, definir o limite ali mesmo. */
export function LimiteCrediario({ cliente, uso, credito, online, podeDefinir, aoSalvar }: {
  cliente: { id: string; nome: string }; uso: number; credito: ReturnType<typeof useLimiteCrediario>;
  online: boolean; podeDefinir: boolean; aoSalvar: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, iniciar] = useTransition();
  const { limite } = credito;

  if (!online) return <p className="ajuda">Sem internet não dá para ver o limite de {cliente.nome}. Ele é conferido quando a venda for enviada.</p>;
  if (!limite) {
    return <p className="ajuda" role="status">{credito.falhou ? 'Não deu para ver o limite agora. Ele é conferido ao finalizar.' : 'Conferindo o limite do cliente…'}</p>;
  }

  const conta = contaDe(limite);
  const cobre = usoDoLimite({ ...conta, uso }).cobre;
  const semLimite = limite.disponivel === null;
  const definindo = !cobre && podeDefinir && limite.valores !== null;
  const digitado = definindo ? lerLimite(texto) : null;
  // enquanto digita o limite novo, a conta já é com ele
  const previa = usoDoLimite({ ...conta, limite: digitado ?? conta.limite, uso });
  const mostraConta = uso > 0 && (!semLimite || digitado !== null);

  function salvar() {
    if (salvando) return;
    setErro('');
    iniciar(async () => {
      try {
        const r = await definirLimiteNaVendaAcao(cliente.id, texto);
        if (!r.ok) { setErro(r.erro); return; }
        credito.mudar(cliente.id, r.limite);
        setTexto('');
        if (usoDoLimite({ ...contaDe(r.limite), uso }).cobre) aoSalvar();
      } catch (e) {
        if (!ehFaltaDeConexao(e)) throw e;
        setErro('A conexão caiu e o limite não foi salvo. Tente de novo.');
      }
    });
  }

  return (
    <div id="limite-crediario" tabIndex={-1} className="limite-crediario" role="group" aria-label="Limite do crediário">
      <div className="limite-crediario-topo">
        <span className="forte">{cliente.nome}</span>
        <span className={`selo-cred numero ${semLimite ? 'selo-cred-leve' : cobre ? 'selo-cred-paga' : 'selo-cred-grave'}`}>
          {semLimite ? 'Sem limite' : `Disponível ${formatarReais(limite.disponivel ?? 0)}`}
        </span>
      </div>
      {definindo ? (
        <>
          {conta.devendo > 0 ? <p className="discreto">Já deve {formatarReais(conta.devendo)} em parcelas abertas.</p> : null}
          <div className="campo">
            <label htmlFor="limite-na-venda">Limite para este cliente (R$)</label>
            <input id="limite-na-venda" inputMode="decimal" autoComplete="off" className="numero" value={texto}
              onChange={(e) => { setTexto(e.target.value); setErro(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } }} />
          </div>
        </>
      ) : null}
      {uso > 0 ? (
        <p className="discreto numero" role="status">
          Esta venda usa {formatarReais(uso)}.
          {mostraConta ? previa.cobre ? ` Sobram ${formatarReais(previa.sobra)}.` : definindo ? ` Faltam ${formatarReais(previa.falta)} de limite.` : '' : ''}
        </p>
      ) : null}
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      {definindo ? (
        <button type="button" className="botao-principal" disabled={salvando || !texto.trim()} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar limite e continuar'}</button>
      ) : !cobre ? (
        <>
          <p>Peça ao dono ou ao gerente para {semLimite ? 'definir' : 'aumentar'} o limite de {cliente.nome}, ou escolha outra forma de pagamento.</p>
          <button type="button" className="botao-neutro" onClick={credito.conferir}>Conferir de novo</button>
        </>
      ) : null}
    </div>
  );
}
