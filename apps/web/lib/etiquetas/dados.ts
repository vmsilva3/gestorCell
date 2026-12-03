// Dados das etiquetas, na transação do comEmpresa.
import { STATUS_EM_ESTOQUE } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import type { PedidoEtiquetas } from './pedido.ts';

export interface EtiquetaAparelho {
  tipo: 'aparelho';
  id: string;
  nome: string;
  capacidadeGb: number | null;
  cor: string | null;
  condicao: string;
  bateria: number | null;
  preco: number | null;
  imei1: string | null;
  serial: string | null;
}

export interface EtiquetaProduto {
  tipo: 'produto';
  id: string;
  nome: string;
  preco: number | null;
  codigoBarras: string | null;
}

export type Etiqueta = EtiquetaAparelho | EtiquetaProduto;

export async function montarEtiquetas(tx: Transacao, p: PedidoEtiquetas): Promise<Etiqueta[]> {
  let idsAparelhos = p.aparelhos;
  if (p.entrada !== null) {
    const daEntrada = await tx<{ id: string }[]>`
      select i.id from item_serializado i join entrada e on e.empresa_id = i.empresa_id and e.id = i.entrada_id
       where e.numero = ${p.entrada} order by i.criado_em, i.id`;
    idsAparelhos = [...new Set([...idsAparelhos, ...daEntrada.map((x) => x.id)])];
  }
  const aparelhos = idsAparelhos.length === 0 ? [] : await tx<Omit<EtiquetaAparelho, 'tipo'>[]>`
    select i.id, m.nome, m.capacidade_gb as "capacidadeGb", m.cor, i.condicao, i.bateria, i.preco, i.imei1, i.serial
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.id = any(${idsAparelhos}::uuid[]) order by array_position(${idsAparelhos}::uuid[], i.id)`;
  const etiquetas: Etiqueta[] = aparelhos.map((a) => ({ tipo: 'aparelho' as const, ...a }));
  if (p.produtos.length > 0) {
    const ids = p.produtos.map((x) => x.id);
    const produtos = await tx<{ id: string; nome: string; preco: number | null; codigoBarras: string | null }[]>`
      select id, nome, preco, codigo_barras as "codigoBarras" from produto where id = any(${ids}::uuid[])`;
    for (const pedido of p.produtos) {
      const prod = produtos.find((x) => x.id === pedido.id);
      if (!prod) continue;
      for (let n = 0; n < pedido.quantidade; n++) etiquetas.push({ tipo: 'produto', id: prod.id, nome: prod.nome, preco: prod.preco, codigoBarras: prod.codigoBarras });
    }
  }
  return etiquetas;
}

/** Opções da tela de escolha: aparelhos em estoque e produtos ativos com saldo. */
export async function opcoesEtiquetas(tx: Transacao) {
  const aparelhos = await tx<{ id: string; nome: string; capacidadeGb: number | null; cor: string | null; imei1: string | null; serial: string | null; preco: number | null }[]>`
    select i.id, m.nome, m.capacidade_gb as "capacidadeGb", m.cor, i.imei1, i.serial, i.preco
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.status = any(${[...STATUS_EM_ESTOQUE]}) order by i.criado_em desc limit 300`;
  const produtos = await tx<{ id: string; nome: string; codigoBarras: string | null; saldo: number }[]>`
    select p.id, p.nome, p.codigo_barras as "codigoBarras", coalesce(sum(s.quantidade), 0)::int as saldo
      from produto p left join produto_saldo s on s.empresa_id = p.empresa_id and s.produto_id = p.id
     where p.ativo group by p.id order by lower(p.nome) limit 300`;
  return { aparelhos: [...aparelhos], produtos: [...produtos] };
}
