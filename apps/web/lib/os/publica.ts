// OS da tela logada no mesmo formato do link público (para o comprovante).
import type { OsPublica, Transacao } from '../db/acesso.ts';

export async function osComoPublica(tx: Transacao, id: string): Promise<OsPublica | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [r] = await tx<{ r: OsPublica | null }[]>`
    select jsonb_build_object(
      'loja', jsonb_build_object('nome', e.nome, 'cnpj', e.cnpj, 'endereco', e.endereco, 'whatsapp', e.whatsapp, 'dias_retirada', e.os_dias_retirada),
      'numero', o.numero, 'tipo', o.tipo, 'status', o.status,
      'quando', to_char(o.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
      'cliente', c.nome, 'aparelho', o.aparelho, 'imei', o.imei, 'serial', o.serial,
      'defeitos', to_jsonb(o.defeitos), 'relato', o.relato, 'checklist', o.checklist, 'acessorios', o.acessorios,
      'risco', o.risco, 'previsao', to_char(o.previsao, 'DD/MM/YYYY'), 'tem_senha', o.senha_tipo <> 'nenhuma',
      'historico', (select coalesce(jsonb_agg(jsonb_build_object('status', h.status_para,
                      'quando', to_char(h.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')) order by h.id), '[]')
                    from os_historico h where h.os_id = o.id and h.status_para is not null),
      'orcamento', case when o.orcamento_enviado_em is not null then os_orcamento_json(o.id) end,
      'entrega', os_entrega_json(o.id),
      'checklist_proprios', (select coalesce(jsonb_object_agg(ci.chave, ci.rotulo), '{}') from checklist_item ci
                              where ci.empresa_id = o.empresa_id and ci.uso = 'os' and ci.rotulo is not null)) as r
      from os o join empresa e on e.id = o.empresa_id join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
     where o.id = ${id}`;
  return r?.r ?? null;
}
