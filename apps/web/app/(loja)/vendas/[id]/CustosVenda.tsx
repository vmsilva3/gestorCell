'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { formatarReais, ROTULO_CUSTO_VENDA, type CustoVenda } from '@gestorcell/core';
import { FormularioCusto } from '@/components/FormularioCusto.tsx';
import { Sensivel } from '@/components/ValoresSensiveis.tsx';
import { adicionarCustoAcao, removerCustoAcao } from '@/lib/vendas/acoes.ts';
import type { CustoNaVenda } from '@/lib/vendas/custos.ts';

/** Ficha da venda: brinde e frete que a loja pagou, com quem lançou e quem tirou. */
export function CustosVenda({ vendaId, custos, podeMudar, podeLancarConta }: { vendaId: string; custos: CustoNaVenda[]; podeMudar: boolean; podeLancarConta: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, iniciar] = useTransition();
  const ativos = custos.filter((c) => !c.removido);
  const removidos = custos.filter((c) => c.removido);

  async function adicionar(c: CustoVenda) {
    setAviso('');
    const r = await adicionarCustoAcao(vendaId, c);
    if (r.erro) return r.erro;
    setAberto(false);
    setAviso(`${c.descricao}: custo adicionado.`);
    router.refresh();
    return null;
  }
  function remover(c: CustoNaVenda) {
    setErro(''); setAviso('');
    iniciar(async () => {
      const r = await removerCustoAcao(vendaId, c.id);
      if (r.erro) { setErro(r.erro); return; }
      setAviso(c.temConta ? `${c.descricao}: custo removido. A conta continua em Contas a pagar.` : `${c.descricao}: custo removido.`);
      router.refresh();
    });
  }

  return (
    <>
      {ativos.length > 0 ? (
        <ul className="lista-escolha">
          {ativos.map((c) => (
            <li key={c.id} className="linha-custo-ficha">
              <span>
                <span className="forte">{ROTULO_CUSTO_VENDA[c.tipo]}: {c.descricao}</span>
                <span className="discreto">{c.temConta ? 'Ligado à conta a pagar' : 'Sem conta a pagar'} · {c.quando}{c.quem ? ` · ${c.quem}` : ''}</span>
              </span>
              <span className="numero"><Sensivel>− {formatarReais(c.valor)}</Sensivel></span>
              {podeMudar ? <button type="button" className="link-botao link-perigo" disabled={enviando} aria-label={`Remover custo ${c.descricao}`} onClick={() => remover(c)}>Remover</button> : null}
            </li>
          ))}
        </ul>
      ) : <p className="ajuda">Nenhum custo lançado. Brinde e frete que a loja paga entram aqui e baixam o lucro; o cliente não vê.</p>}
      <p className="ajuda" role="status" aria-live="polite">{aviso}</p>
      {erro ? <p className="erro" role="alert">{erro}</p> : null}
      {podeMudar ? (aberto
        ? <FormularioCusto podeLancarConta={podeLancarConta} adicionar={adicionar} cancelar={() => setAberto(false)} />
        : <button type="button" className="botao-neutro botao-pequeno" onClick={() => { setAviso(''); setAberto(true); }}>Adicionar custo</button>) : null}
      {removidos.length > 0 ? (
        <details className="custos-removidos">
          <summary>Custos removidos ({removidos.length})</summary>
          <ul className="lista-escolha">
            {removidos.map((c) => (
              <li key={c.id} className="linha-custo-ficha">
                <span>
                  <span>{ROTULO_CUSTO_VENDA[c.tipo]}: {c.descricao}</span>
                  <span className="discreto">Lançado em {c.quando}{c.quem ? ` por ${c.quem}` : ''} · removido em {c.removido!.quando}{c.removido!.quem ? ` por ${c.removido!.quem}` : ''}</span>
                </span>
                <span className="numero"><Sensivel>{formatarReais(c.valor)}</Sensivel></span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
