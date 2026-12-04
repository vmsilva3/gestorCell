// Compra de aparelho usado de um cliente (entrada do tipo "cliente"): o termo
// para imprimir e assinar, e o desfazer (dinheiro de volta ao caixa).
import { motivoNaoDesfazCompra, problemasDoChecklist, type Centavos, type FormaCompra } from '@gestorcell/core';
import { checklistDaLoja } from '../checklist/dados.ts';
import type { Transacao } from '../db/acesso.ts';

export interface CompraCliente {
  id: string;
  numero: number;
  quando: string;
  loja: { nome: string; cnpj: string | null; endereco: string | null; whatsapp: string | null };
  cliente: string;
  documento: string;
  total: Centavos;
  forma: FormaCompra;
  aparelhos: { aparelho: string; identificacao: string; problemas: string[] }[];
  /** Motivo, quando a compra foi desfeita. */
  desfeita: { motivo: string; quando: string } | null;
  /** Por que não dá para desfazer (null = dá). */
  naoDesfaz: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function lerCompraCliente(tx: Transacao, id: string): Promise<CompraCliente | null> {
  if (!UUID.test(id)) return null;
  const [c] = await tx<{
    numero: number; quando: string; lojaNome: string; cnpj: string | null; endereco: string | null; whatsapp: string | null;
    cliente: string; documento: string | null; total: number; forma: FormaCompra | null; caixaAberto: boolean;
    motivo: string | null; desfeitaEm: string | null;
  }[]>`
    select en.numero::int as numero, to_char(en.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando,
           e.nome as "lojaNome", e.cnpj, e.endereco, e.whatsapp, p.nome as cliente, p.documento, en.total::int as total,
           m.forma, coalesce(cx.status = 'aberto', false) as "caixaAberto",
           d.motivo, to_char(d.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "desfeitaEm"
      from entrada en
      join empresa e on e.id = en.empresa_id
      join pessoa p on p.empresa_id = en.empresa_id and p.id = en.cliente_id
      left join caixa_movimento m on m.empresa_id = en.empresa_id and m.origem_id = en.id and m.tipo = 'compra'
      left join caixa cx on cx.empresa_id = m.empresa_id and cx.id = m.caixa_id
      left join compra_desfeita d on d.empresa_id = en.empresa_id and d.entrada_id = en.id
     where en.id = ${id} and en.tipo = 'cliente'`;
  if (!c) return null;
  const itens = await tx<{ aparelho: string; identificacao: string; status: string; checklist: unknown }[]>`
    select m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as aparelho,
           case when i.imei1 is not null then 'IMEI ' || i.imei1 when i.serial is not null then 'nº de série ' || i.serial else 'IMEI pendente' end as identificacao,
           i.status, ci.checklist
      from item_serializado i
      join modelo m on m.id = i.modelo_id
      left join compra_cliente_item ci on ci.empresa_id = i.empresa_id and ci.item_id = i.id
     where i.entrada_id = ${id} order by i.criado_em, i.id`;
  const itensTroca = await checklistDaLoja(tx, 'troca');
  const desfeita = c.motivo ? { motivo: c.motivo, quando: c.desfeitaEm ?? '' } : null;
  return {
    id,
    numero: c.numero,
    quando: c.quando,
    loja: { nome: c.lojaNome, cnpj: c.cnpj, endereco: c.endereco, whatsapp: c.whatsapp },
    cliente: c.cliente,
    documento: c.documento ?? '',
    total: c.total,
    forma: c.forma ?? 'dinheiro',
    aparelhos: itens.map((i) => ({ aparelho: i.aparelho, identificacao: i.identificacao, problemas: problemasDoChecklist(i.checklist, itensTroca) })),
    desfeita,
    naoDesfaz: motivoNaoDesfazCompra({ desfeita: Boolean(desfeita), caixaAberto: c.caixaAberto, status: itens.map((i) => i.status) }),
  };
}

/** Desfaz a compra no banco (que confere as mesmas condições): o dinheiro volta ao caixa e os aparelhos saem do estoque. */
export async function desfazerCompra(tx: Transacao, id: string, motivo: string): Promise<{ numero: number; itens: number; valor: Centavos }> {
  const [r] = await tx<{ r: { numero: number; itens: number; valor: number } }[]>`
    select desfazer_compra_cliente(${id}::uuid, ${motivo}) as r`;
  if (!r) throw new Error('desfazer_compra_cliente não devolveu resultado');
  return { numero: Number(r.r.numero), itens: Number(r.r.itens), valor: Number(r.r.valor) };
}
