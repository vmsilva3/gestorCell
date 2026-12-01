// Busca geral, na transação do comEmpresa: cada grupo só é consultado se a
// pessoa tem a permissão de ver aquela tela.
import { formatarReais, formatarWhatsapp, pode, ROTULO_STATUS, ROTULO_STATUS_OS, type StatusItem, type StatusOs } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { nomeAparelho, ROTULO_CONDICAO } from '../formato.ts';
import type { GrupoBusca, ItemBusca, Termo } from './regras.ts';

const POR_GRUPO = 5;
const juntar = (...partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join(' · ');
/** O "R$" não se separa do valor na quebra de linha. */
const reais = (v: number) => formatarReais(v).replace('R$ ', 'R$\u00a0');
/** Só aparelho que ainda pode ser vendido mostra preço. */
const COM_PRECO: readonly StatusItem[] = ['disponivel', 'reservado', 'em_revisao', 'em_conserto'];
/** A descrição gravada traz detalhes depois de " · "; aqui basta o produto. */
const produto = (d: string | null) => d?.split(' · ')[0] ?? null;

async function aparelhos(tx: Transacao, t: Termo, verVenda: boolean): Promise<ItemBusca[]> {
  const linhas = await tx<{ id: string; nome: string; capacidade_gb: number | null; cor: string | null; condicao: string; status: StatusItem; bateria: number | null; preco: number | null; imei1: string | null; serial: string | null; troca: number | null }[]>`
    select i.id, m.nome, m.capacidade_gb, m.cor, i.condicao, i.status, i.bateria, i.preco::int as preco, i.imei1, i.serial,
           (select v.numero::int from venda_troca vt join venda v on v.empresa_id = vt.empresa_id and v.id = vt.venda_id
             where vt.empresa_id = i.empresa_id and vt.item_id = i.id limit 1) as troca
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.imei1 = ${t.codigo} or i.imei2 = ${t.codigo} or i.serial = ${t.codigo}
        or (${t.digitos} <> '' and (i.imei1 like ${`%${t.digitos}%`} or i.imei2 like ${`%${t.digitos}%`}))
        or (length(${t.codigo}::text) >= 4 and i.serial like ${`%${t.codigo.replace(/[\\%_]/g, (c) => `\\${c}`)}%`})
        or concat_ws(' ', m.nome, m.capacidade_gb || ' GB', m.cor) ilike ${t.padrao}
        or concat_ws(' ', m.nome, m.capacidade_gb || 'GB', m.cor) ilike ${t.padrao}
        or concat_ws(' ', m.nome, (m.capacidade_gb / 1024) || ' TB', m.cor) ilike ${t.padrao}
     order by (i.imei1 = ${t.codigo} or i.imei2 = ${t.codigo} or i.serial = ${t.codigo}) desc nulls last,
              (i.status in ('disponivel', 'reservado')) desc, (i.status in ('em_revisao', 'em_conserto')) desc, i.criado_em desc
     limit ${POR_GRUPO}`;
  return linhas.map((i) => ({
    chave: `aparelho-${i.id}`, href: `/estoque/${i.id}`,
    titulo: juntar(nomeAparelho(i), ROTULO_CONDICAO[i.condicao] ?? i.condicao),
    detalhe: juntar(ROTULO_STATUS[i.status], i.bateria !== null && `bateria ${i.bateria}%`,
      i.troca !== null && verVenda ? `troca da venda #${i.troca}` : COM_PRECO.includes(i.status) && i.preco !== null && reais(i.preco)),
    imei: i.imei1, serial: i.serial,
  }));
}

async function clientes(tx: Transacao, t: Termo, verVenda: boolean): Promise<ItemBusca[]> {
  const linhas = await tx<{ id: string; nome: string; whatsapp: string | null; comprou: string | null; quando: string | null }[]>`
    select p.id, p.nome, p.whatsapp, u.descricao as comprou, u.quando
      from pessoa p
      left join lateral (
        select vi.descricao, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM') as quando
          from venda v join venda_item vi on vi.empresa_id = v.empresa_id and vi.venda_id = v.id
          left join item_serializado i on i.empresa_id = vi.empresa_id and i.id = vi.item_id
         where ${verVenda}::boolean and v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida'
         order by (vi.descricao ilike ${t.padrao} or (${t.digitos} <> '' and i.imei1 like ${`%${t.digitos}%`})) desc, v.criado_em desc, vi.total desc
         limit 1) u on true
     where p.eh_cliente and (p.nome ilike ${t.padrao}
        or (${t.digitos} <> '' and (p.whatsapp like ${`%${t.digitos}%`} or p.documento like ${`%${t.digitos}%`}))
        or (${verVenda}::boolean and exists (
             select 1 from venda v join venda_item vi on vi.empresa_id = v.empresa_id and vi.venda_id = v.id
               left join item_serializado i on i.empresa_id = vi.empresa_id and i.id = vi.item_id
              where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida'
                and (vi.descricao ilike ${t.padrao} or (${t.digitos} <> '' and (i.imei1 like ${`%${t.digitos}%`} or i.imei2 like ${`%${t.digitos}%`}))))))
     order by (p.nome ilike ${t.padrao}) desc, lower(p.nome) limit ${POR_GRUPO}`;
  return linhas.map((p) => ({
    chave: `cliente-${p.id}`, href: `/clientes/${p.id}`, titulo: p.nome,
    detalhe: juntar(p.comprou && `Comprou ${produto(p.comprou)} em ${p.quando}`, p.whatsapp && formatarWhatsapp(p.whatsapp)) || 'Sem telefone',
  }));
}

async function vendas(tx: Transacao, t: Termo): Promise<ItemBusca[]> {
  if (t.so === 'os') return [];
  const soNumero = t.so === 'venda';
  const linhas = await tx<{ id: string; numero: number; total: number; status: string; quando: string; item: string | null }[]>`
    select v.id, v.numero::int as numero, v.total::int as total, v.status, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM') as quando,
           (select vi.descricao from venda_item vi where vi.empresa_id = v.empresa_id and vi.venda_id = v.id order by vi.total desc limit 1) as item
      from venda v left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id
     where v.numero = ${t.numero}::bigint
        or (not ${soNumero}::boolean and (c.nome ilike ${t.padrao} or exists (
             select 1 from venda_item vi left join item_serializado i on i.empresa_id = vi.empresa_id and i.id = vi.item_id
              where vi.empresa_id = v.empresa_id and vi.venda_id = v.id
                and (vi.descricao ilike ${t.padrao} or i.serial = ${t.codigo}
                     or (${t.digitos} <> '' and (i.imei1 like ${`%${t.digitos}%`} or i.imei2 like ${`%${t.digitos}%`}))))))
     order by (v.numero = ${t.numero}::bigint) desc nulls last, v.criado_em desc limit ${POR_GRUPO}`;
  return linhas.map((v) => ({
    chave: `venda-${v.id}`, href: `/vendas/${v.id}`, titulo: `Venda #${v.numero}`,
    detalhe: juntar(produto(v.item), reais(v.total), v.quando, v.status === 'cancelada' && 'cancelada'),
  }));
}

async function ordens(tx: Transacao, t: Termo): Promise<ItemBusca[]> {
  if (t.so === 'venda') return [];
  const soNumero = t.so === 'os';
  const linhas = await tx<{ id: string; numero: number; aparelho: string; defeito: string | null; status: StatusOs }[]>`
    select o.id, o.numero::int as numero, o.aparelho, o.defeitos[1] as defeito, o.status
      from os o join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
     where o.numero = ${t.numero}::bigint
        or (not ${soNumero}::boolean and (o.aparelho ilike ${t.padrao} or c.nome ilike ${t.padrao} or o.imei = ${t.codigo} or o.serial = ${t.codigo}
            or (${t.digitos} <> '' and o.imei like ${`%${t.digitos}%`})))
     order by (o.numero = ${t.numero}::bigint) desc nulls last, o.criado_em desc limit ${POR_GRUPO}`;
  return linhas.map((o) => ({
    chave: `os-${o.id}`, href: `/assistencia/${o.id}`, titulo: `OS #${o.numero}`,
    detalhe: juntar(o.aparelho, o.defeito, ROTULO_STATUS_OS[o.status]),
  }));
}

export async function buscarGeral(tx: Transacao, t: Termo, permissoes: readonly string[]): Promise<GrupoBusca[]> {
  const verVenda = pode(permissoes, 'venda.ver');
  const grupos: GrupoBusca[] = [
    { titulo: 'Aparelhos', itens: pode(permissoes, 'estoque.ver') && !t.so ? await aparelhos(tx, t, verVenda) : [] },
    { titulo: 'Clientes', itens: pode(permissoes, 'clientes.ver') && !t.so ? await clientes(tx, t, verVenda) : [] },
    { titulo: 'Vendas e OS', itens: [...(verVenda ? await vendas(tx, t) : []), ...(pode(permissoes, 'os.ver') ? await ordens(tx, t) : [])] },
  ];
  return grupos.filter((g) => g.itens.length > 0);
}
