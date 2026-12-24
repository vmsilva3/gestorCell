// Muda o preço de vários aparelhos numa transação só: salva todos ou nenhum.
// Recebe a transação aberta por comEmpresa (a RLS limita à empresa da sessão).
import { ErroDominio, estaEmEstoque, precoMudado, type StatusItem } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import type { Quem } from '../aparelho/ficha.ts';
import { nomeAparelho } from '../formato.ts';
import type { PedidoPrecos } from './precos.ts';

/** Algum aparelho mudou enquanto a pessoa conferia: a tela pede para atualizar. */
export const PRECOS_DESATUALIZADOS = 'PRECOS_DESATUALIZADOS';

interface Atual { id: string; modelo: string; capacidadeGb: number | null; cor: string | null; status: StatusItem; preco: number | null }

export async function mudarPrecos(tx: Transacao, { itens, mudanca }: PedidoPrecos, q: Quem): Promise<number> {
  // trava sempre na mesma ordem, para duas mudanças juntas não se bloquearem
  const atuais = await tx<Atual[]>`
    select i.id, m.nome as modelo, m.capacidade_gb as "capacidadeGb", m.cor, i.status, i.preco
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.id = any(${itens.map((i) => i.id)}::uuid[])
     order by i.id
       for update of i`;
  if (atuais.length !== itens.length) {
    throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Nada foi salvo: um dos aparelhos não foi encontrado. Atualize a lista e escolha de novo.');
  }
  const vistos = new Map(itens.map((i) => [i.id, i.precoDe]));
  const mudaram = atuais.filter((a) => !estaEmEstoque(a.status) || a.preco !== vistos.get(a.id));
  if (mudaram.length) {
    const nomes = mudaram.slice(0, 3).map((a) =>
      `${nomeAparelho({ nome: a.modelo, capacidade_gb: a.capacidadeGb, cor: a.cor })} (${estaEmEstoque(a.status) ? 'mudou de preço' : 'saiu do estoque'})`);
    const resto = mudaram.length - nomes.length;
    throw new ErroDominio(PRECOS_DESATUALIZADOS, `Nada foi salvo. Enquanto você conferia: ${nomes.join(', ')}${resto ? ` e mais ${resto}` : ''}. Atualize a lista e confira de novo.`);
  }
  const novos = atuais.map((a) => ({ id: a.id, de: a.preco, para: precoMudado(a.preco, mudanca) })).filter((n) => n.de !== n.para);
  if (!novos.length) return 0;
  const linhas = tx.json(novos as never);
  await tx`
    update item_serializado i set preco = n.para
      from jsonb_to_recordset(${linhas}) as n(id uuid, para bigint)
     where i.id = n.id`;
  // mesma ação da ficha: o histórico de cada aparelho mostra o antes, o depois e quem mudou
  await tx`
    insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
    select ${q.empresaId}::uuid, ${q.usuarioId}::uuid, 'alterar_preco', 'aparelho', n.id, jsonb_build_object('preco_de', n.de, 'preco_para', n.para, 'em_conjunto', ${novos.length}::int)
      from jsonb_to_recordset(${linhas}) as n(id uuid, de bigint, para bigint)`;
  return novos.length;
}
