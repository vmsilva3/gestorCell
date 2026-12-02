// Termo da compra de aparelho usado de um cliente (entrada do tipo "cliente").
import type { Centavos } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

export interface CompraCliente {
  numero: number;
  quando: string;
  loja: { nome: string; cnpj: string | null; endereco: string | null; whatsapp: string | null };
  cliente: string;
  documento: string;
  total: Centavos;
  forma: 'dinheiro' | 'pix';
  aparelhos: { aparelho: string; identificacao: string }[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function lerCompraCliente(tx: Transacao, id: string): Promise<CompraCliente | null> {
  if (!UUID.test(id)) return null;
  const [c] = await tx<(Omit<CompraCliente, 'aparelhos' | 'loja'> & { lojaNome: string; cnpj: string | null; endereco: string | null; whatsapp: string | null })[]>`
    select en.numero::int as numero, to_char(en.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando,
           e.nome as "lojaNome", e.cnpj, e.endereco, e.whatsapp, p.nome as cliente, p.documento, en.total::int as total,
           coalesce((select m.forma from caixa_movimento m where m.empresa_id = en.empresa_id and m.origem_id = en.id and m.tipo = 'compra' limit 1), 'dinheiro') as forma
      from entrada en
      join empresa e on e.id = en.empresa_id
      join pessoa p on p.empresa_id = en.empresa_id and p.id = en.cliente_id
     where en.id = ${id} and en.tipo = 'cliente'`;
  if (!c) return null;
  const aparelhos = await tx<CompraCliente['aparelhos']>`
    select m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as aparelho,
           case when i.imei1 is not null then 'IMEI ' || i.imei1 when i.serial is not null then 'série ' || i.serial else 'IMEI pendente' end as identificacao
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.entrada_id = ${id} order by i.criado_em, i.id`;
  const { lojaNome, cnpj, endereco, whatsapp, ...resto } = c;
  return { ...resto, loja: { nome: lojaNome, cnpj, endereco, whatsapp }, aparelhos: [...aparelhos] };
}
