'use client';

import { useActionState, useMemo, useState } from 'react';
import { formatarReais, ROTULO_FORMA_REEMBOLSO, valorDaDevolucao } from '@gestorcell/core';
import { Confirmar } from '@/components/Confirmar.tsx';
import { Formulario } from '@/components/Formulario.tsx';
import { devolverItensAcao, type EstadoDevolver } from '@/lib/vendas/acoes.ts';

interface ItemDevolvivel { id: number; descricao: string; quantidade: number; total: number; aparelho: boolean; devolvidaQtd: number; devolvidoValor: number }

/**
 * Devolução parcial: escolhe os itens e as quantidades; o reembolso sai do
 * caixa aberto. Na venda da entrega de uma OS (`daOs`) é a devolução de
 * valor: nada volta ao estoque (a peça ficou no aparelho).
 */
export function DevolverItens({ vendaId, itens, reembolsavel, daOs = false }: { vendaId: string; itens: ItemDevolvivel[]; reembolsavel: number; daOs?: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoDevolver, FormData>(devolverItensAcao, {});
  const [qtd, setQtd] = useState<Record<number, number>>({});
  const abertos = itens.filter((i) => i.quantidade - i.devolvidaQtd > 0);
  const escolhidos = abertos.filter((i) => (qtd[i.id] ?? 0) > 0).map((i) => ({ vendaItemId: i.id, quantidade: qtd[i.id]! }));
  const total = useMemo(() => abertos.reduce((a, i) => {
    const q = qtd[i.id] ?? 0;
    return q > 0 ? a + valorDaDevolucao({ total: i.total, quantidade: i.quantidade, custoUnitario: 0, devolvidaQtd: i.devolvidaQtd, devolvidoValor: i.devolvidoValor }, q, !daOs).valor : a;
  }, 0), [abertos, qtd]);
  const temAparelho = !daOs && abertos.some((i) => i.aparelho && (qtd[i.id] ?? 0) > 0);
  const passa = total > reembolsavel;

  return (
    <Formulario action={acao} className="formulario-acao sem-borda">
      <input type="hidden" name="id" value={vendaId} />
      <input type="hidden" name="itens" value={JSON.stringify(escolhidos)} />
      <ul className="lista-escolha">
        {abertos.map((i) => {
          const resta = i.quantidade - i.devolvidaQtd;
          return (
            <li key={i.id} className="linha-produto-etiqueta">
              {i.aparelho || resta === 1 ? (
                <label className="opcao">
                  <input type="checkbox" checked={(qtd[i.id] ?? 0) > 0} onChange={(e) => setQtd((x) => ({ ...x, [i.id]: e.target.checked ? 1 : 0 }))} />
                  {i.descricao}
                </label>
              ) : (
                <>
                  <label htmlFor={`dev-${i.id}`}>{i.descricao} <span className="discreto">(até {resta})</span></label>
                  <input id={`dev-${i.id}`} className="campo-qtd" type="number" min={0} max={resta} inputMode="numeric" value={qtd[i.id] ?? 0}
                    onChange={(e) => setQtd((x) => ({ ...x, [i.id]: Math.max(0, Math.min(resta, Math.trunc(Number(e.target.value) || 0))) }))} />
                </>
              )}
            </li>
          );
        })}
      </ul>
      <div className="grade-campos">
        <div className="campo">
          <label htmlFor="dev-forma">Reembolso em</label>
          <select id="dev-forma" name="forma" defaultValue="pix">
            {(Object.keys(ROTULO_FORMA_REEMBOLSO) as (keyof typeof ROTULO_FORMA_REEMBOLSO)[]).map((f) => <option key={f} value={f}>{ROTULO_FORMA_REEMBOLSO[f]}</option>)}
          </select>
        </div>
        {temAparelho ? (
          <div className="campo">
            <label htmlFor="dev-destino">O aparelho volta</label>
            <select id="dev-destino" name="destino" defaultValue="em_revisao">
              <option value="em_revisao">Em revisão (testar antes)</option>
              <option value="disponivel">Disponível para venda</option>
            </select>
          </div>
        ) : null}
        <div className="campo">
          <label htmlFor="dev-motivo">Motivo da devolução</label>
          <input id="dev-motivo" name="motivo" maxLength={300} required placeholder={daOs ? 'Serviço não resolveu, cobrança errada…' : 'Não serviu, defeito, desistiu…'} />
        </div>
      </div>
      <p className={passa ? 'erro' : 'forte'} role="status">
        {escolhidos.length ? `Devolver ${formatarReais(total)} ao cliente.` : 'Escolha o que o cliente está devolvendo.'}
        {passa ? ` Passa do que ele pagou em dinheiro, Pix ou cartão (${formatarReais(reembolsavel)})${daOs ? '.' : ': venda no crediário ou com troca, cancele a venda.'}` : ''}
      </p>
      {estado.erro ? <p className="erro" role="alert">{estado.erro}</p> : null}
      <div className="linha-acao">
        <Confirmar rotulo={daOs ? 'Devolver valor' : 'Devolver itens'} titulo={`Devolver ${formatarReais(total)} ao cliente?`} voltar="Voltar"
          enviando={enviando} textoEnviando="Devolvendo…" desabilitado={escolhidos.length === 0 || passa}>
          <p>{daOs ? 'O valor sai do caixa aberto. A peça usada no reparo não volta ao estoque.' : 'Os itens voltam ao estoque e o reembolso sai do caixa aberto.'}</p>
          <p>Não dá para desfazer a devolução.</p>
        </Confirmar>
      </div>
    </Formulario>
  );
}
