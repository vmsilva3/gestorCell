// Recibo da venda (tela logada) e o link para o cliente.
import { randomBytes } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import type { ReciboPublico, Transacao } from '../db/acesso.ts';

const UUID = /^[0-9a-f-]{36}$/i;

/** Mesmo formato do recibo pelo link, lido com a empresa da sessão. */
export async function reciboDaVenda(tx: Transacao, id: string): Promise<ReciboPublico | null> {
  if (!UUID.test(id)) return null;
  const [r] = await tx<{ r: ReciboPublico | null }[]>`
    select jsonb_build_object(
      'loja', jsonb_build_object('nome', e.nome, 'cnpj', e.cnpj, 'endereco', e.endereco, 'whatsapp', e.whatsapp, 'termo', e.termo_garantia),
      'numero', v.numero, 'status', v.status,
      'quando', to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
      'cliente', c.nome, 'cliente_documento', c.documento, 'vendedor', u.nome,
      'subtotal', v.subtotal, 'desconto', v.desconto, 'total', v.total,
      'itens', (select coalesce(jsonb_agg(jsonb_build_object('descricao', i.descricao, 'quantidade', i.quantidade, 'preco', i.preco_unitario,
                  'desconto', i.desconto, 'total', i.total, 'garantia', to_char(i.garantia_fim, 'DD/MM/YYYY')) order by i.id), '[]')
                  from venda_item i where i.venda_id = v.id),
      'trocas', (select coalesce(jsonb_agg(jsonb_build_object('descricao',
                  m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, ''),
                  'identificacao', coalesce('IMEI ' || i.imei1, 'Série ' || i.serial), 'valor', t.valor) order by t.id), '[]')
                  from venda_troca t join item_serializado i on i.empresa_id = t.empresa_id and i.id = t.item_id join modelo m on m.id = i.modelo_id
                 where t.venda_id = v.id),
      'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('forma', p.forma, 'valor', p.valor, 'parcelas', p.parcelas) order by p.id), '[]')
                  from venda_pagamento p where p.venda_id = v.id)) as r
      from venda v
      join empresa e on e.id = v.empresa_id
      left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id
      left join usuario u on u.empresa_id = v.empresa_id and u.id = v.vendedor_id
     where v.id = ${id}`;
  return r?.r ?? null;
}

/**
 * Token do link do recibo: cria na primeira vez e reaproveita enquanto o link
 * abre (prazo em PRAZO_LINK_RECIBO_DIAS). Vencido ou `novo` ("Gerar link
 * novo"): troca o token, e o link anterior para de abrir. 32 bytes aleatórios
 * (impossível de adivinhar).
 */
export async function tokenDoRecibo(tx: Transacao, id: string, novo = false): Promise<string> {
  if (!UUID.test(id)) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
  const [v] = await tx<{ token: string | null; aberto: boolean }[]>`
    select recibo_token as token, link_recibo_aberto(coalesce(recibo_token_em, criado_em)) as aberto from venda where id = ${id} for update`;
  if (!v) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
  if (v.token && v.aberto && !novo) return v.token;
  const token = randomBytes(32).toString('base64url');
  await tx`update venda set recibo_token = ${token} where id = ${id}`;
  return token;
}

export interface ConfigRecibo { endereco: string | null; whatsapp: string | null; termo: string | null }

export async function configRecibo(tx: Transacao): Promise<ConfigRecibo> {
  const [c] = await tx<ConfigRecibo[]>`select endereco, whatsapp, termo_garantia as termo from empresa`;
  return c ?? { endereco: null, whatsapp: null, termo: null };
}

export async function salvarConfigRecibo(tx: Transacao, c: ConfigRecibo, q: { empresaId: string; usuarioId: string }): Promise<void> {
  await tx`update empresa set endereco = ${c.endereco}, whatsapp = ${c.whatsapp}, termo_garantia = ${c.termo}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'config_recibo', 'empresa', ${q.empresaId}, ${tx.json({ endereco: c.endereco, whatsapp: c.whatsapp, termo: c.termo !== null })})`;
}
