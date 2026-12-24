// Clientes: lista, ficha 360º, cadastro, pós-venda e aniversariantes.
import {
  diasAteAniversario, ErroDominio, FIM_DO_MARCO, JANELA_ANIVERSARIANTES, marcoDoPosVenda, MARCOS_POS_VENDA, type Centavos, type MarcoPosVenda,
} from '@gestorcell/core';
import { lerIndicadoPor, type DadosCliente } from './regras.ts';

export type { DadosCliente } from './regras.ts';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';

const UUID = /^[0-9a-f-]{36}$/i;

export interface ClienteNaLista {
  id: string; nome: string; whatsapp: string | null; origem: string | null; compras: number; totalGasto: Centavos; ultimaCompra: string | null;
  devendo: Centavos; atrasado: Centavos; parcelas: number; pagas: number; abertas: number; garantias: number;
}

export async function listarClientes(tx: Transacao, busca: string, hoje: string): Promise<ClienteNaLista[]> {
  const t = busca.trim().slice(0, 80);
  const digitos = t.replace(/\D/g, '');
  const padrao = t ? `%${escaparLike(t)}%` : null;
  const linhas = await tx<ClienteNaLista[]>`
    select p.id, p.nome, p.whatsapp, p.origem,
           (select count(*) from venda v where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida')::int as compras,
           (coalesce((select sum(v.total) from venda v where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida'), 0)
            - coalesce((select sum(d.valor) from devolucao d join venda v on v.empresa_id = d.empresa_id and v.id = d.venda_id where v.cliente_id = p.id), 0))::bigint::int as "totalGasto",
           (select to_char(max(v.criado_em) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') from venda v where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida') as "ultimaCompra",
           coalesce(c.devendo, 0)::bigint::int as devendo, coalesce(c.atrasado, 0)::bigint::int as atrasado,
           coalesce(c.parcelas, 0)::int as parcelas, coalesce(c.pagas, 0)::int as pagas, coalesce(c.abertas, 0)::int as abertas,
           ((select count(*) from venda_item vi join venda v on v.empresa_id = vi.empresa_id and v.id = vi.venda_id
              where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida' and vi.garantia_fim >= ${hoje}::date)
            + (select count(*) from os o where o.empresa_id = p.empresa_id and o.cliente_id = p.id and o.garantia_reparo_fim >= ${hoje}::date))::int as garantias
      from pessoa p
      left join lateral (
        select sum(l.valor - l.valor_pago) filter (where l.pago_em is null) as devendo,
               sum(l.valor - l.valor_pago) filter (where l.pago_em is null and l.vencimento < ${hoje}::date) as atrasado,
               count(*) as parcelas, count(*) filter (where l.pago_em is not null) as pagas, count(*) filter (where l.pago_em is null) as abertas
          from lancamento l
         where l.empresa_id = p.empresa_id and l.pessoa_id = p.id and l.crediario and l.cancelado_em is null
      ) c on true
     where p.eh_cliente and (${padrao}::text is null or p.nome ilike ${padrao} or (length(${digitos}) >= 4 and (p.whatsapp like ${`%${digitos}%`} or p.documento like ${`%${digitos}%`})))
     order by lower(p.nome) limit 300`;
  return [...linhas];
}

/** Quantos clientes a loja tem (o título da lista; a lista mostra até 300). */
export async function contarClientes(tx: Transacao): Promise<number> {
  const [r] = await tx<{ n: number }[]>`select count(*)::int as n from pessoa where eh_cliente`;
  return r?.n ?? 0;
}

export interface FichaCliente extends DadosCliente {
  id: string; criadoEm: string; limite: Centavos | null; totalGasto: Centavos; devendo: Centavos;
  compras: { id: string; numero: number; quando: string; total: Centavos; status: string }[];
  aparelhos: { descricao: string; quando: string; garantiaFim: string | null; itemId: string | null; imei: string | null; serial: string | null }[];
  indicadoPor: { id: string; nome: string; whatsapp: string | null } | null; indicou: number;
  os: { id: string; numero: number; aparelho: string; status: string; quando: string; garantiaFim: string | null }[];
  garantiasAtivas: { descricao: string; ate: string }[];
}

export async function lerCliente(tx: Transacao, id: string, hoje: string): Promise<FichaCliente | null> {
  if (!UUID.test(id)) return null;
  const [p] = await tx<(DadosCliente & { id: string; criadoEm: string; limite: number | null })[]>`
    select id, nome, tipo_pessoa as "tipoPessoa", documento, whatsapp, email, to_char(aniversario, 'YYYY-MM-DD') as aniversario, endereco, origem, observacao,
           to_char(criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as "criadoEm", limite_crediario::int as limite
      from pessoa where id = ${id} and eh_cliente`;
  if (!p) return null;
  const compras = await tx<FichaCliente['compras']>`
    select id, numero::int as numero, to_char(criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as quando, total::int as total, status
      from venda where cliente_id = ${id} order by criado_em desc limit 100`;
  const aparelhos = await tx<FichaCliente['aparelhos']>`
    select vi.descricao, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as quando, to_char(vi.garantia_fim, 'DD/MM/YYYY') as "garantiaFim",
           vi.item_id as "itemId", i.imei1 as imei, i.serial
      from venda_item vi join venda v on v.empresa_id = vi.empresa_id and v.id = vi.venda_id
      left join item_serializado i on i.empresa_id = vi.empresa_id and i.id = vi.item_id
     where v.cliente_id = ${id} and v.status = 'concluida' and vi.item_id is not null order by v.criado_em desc limit 50`;
  const [ind] = await tx<{ indicadoPor: { id: string; nome: string; whatsapp: string | null } | null; indicou: number }[]>`
    select (select jsonb_build_object('id', q.id, 'nome', q.nome, 'whatsapp', q.whatsapp) from pessoa q where q.id = p.indicado_por) as "indicadoPor",
           (select count(*) from pessoa f where f.indicado_por = p.id)::int as indicou
      from pessoa p where p.id = ${id}`;
  const os = await tx<FichaCliente['os']>`
    select id, numero::int as numero, aparelho, status, to_char(criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as quando,
           to_char(garantia_reparo_fim, 'DD/MM/YYYY') as "garantiaFim"
      from os where cliente_id = ${id} order by criado_em desc limit 50`;
  const garantias = await tx<FichaCliente['garantiasAtivas']>`
    select vi.descricao, to_char(vi.garantia_fim, 'DD/MM/YYYY') as ate
      from venda_item vi join venda v on v.empresa_id = vi.empresa_id and v.id = vi.venda_id
     where v.cliente_id = ${id} and v.status = 'concluida' and vi.garantia_fim >= ${hoje}::date
    union all
    select 'Reparo da OS ' || lpad(numero::text, 6, '0') || ' · ' || aparelho, to_char(garantia_reparo_fim, 'DD/MM/YYYY')
      from os where cliente_id = ${id} and garantia_reparo_fim >= ${hoje}::date`;
  const [t] = await tx<{ total: number; devendo: number }[]>`
    select (coalesce((select sum(total) from venda where cliente_id = ${id} and status = 'concluida'), 0)
            - coalesce((select sum(d.valor) from devolucao d join venda v on v.id = d.venda_id where v.cliente_id = ${id}), 0))::bigint::int as total,
           coalesce((select sum(valor - valor_pago) from lancamento where pessoa_id = ${id} and crediario and pago_em is null and cancelado_em is null), 0)::bigint::int as devendo`;
  return {
    ...p, compras: [...compras], aparelhos: [...aparelhos], os: [...os], garantiasAtivas: [...garantias], totalGasto: t?.total ?? 0, devendo: t?.devendo ?? 0,
    indicadoPor: ind?.indicadoPor ?? null, indicou: ind?.indicou ?? 0,
  };
}

/** Quem indicou, escolhido na lista: confere se é cliente desta loja e não é o próprio. */
async function conferirIndicador(tx: Transacao, id: string, proprio: string | null): Promise<string> {
  const [c] = UUID.test(id) ? await tx<{ id: string }[]>`select id from pessoa where eh_cliente and id = ${id}::uuid and id is distinct from ${proprio}::uuid` : [];
  if (!c) throw new ErroDominio('INDICADOR_NAO_ENCONTRADO', 'Não achamos o cliente que indicou. Busque de novo e escolha na lista.');
  return c.id;
}

/** Acha quem indicou pelo WhatsApp ou pelo nome digitado; não achou ou achou mais de um: erro dizendo o que fazer. */
async function acharIndicador(tx: Transacao, texto: string, proprio: string | null): Promise<string | null> {
  const busca = lerIndicadoPor(texto);
  if (!busca) return null;
  const achados = 'whatsapp' in busca
    ? await tx<{ id: string }[]>`select id from pessoa where eh_cliente and whatsapp = ${busca.whatsapp} and id is distinct from ${proprio}::uuid limit 2`
    : await tx<{ id: string }[]>`select id from pessoa where eh_cliente and lower(nome) = lower(${busca.nome}) and id is distinct from ${proprio}::uuid limit 2`;
  if (achados.length === 0) throw new ErroDominio('INDICADOR_NAO_ENCONTRADO', 'Não achamos o cliente que indicou. Digite o WhatsApp dele ou o nome como está no cadastro.');
  if (achados.length > 1) throw new ErroDominio('INDICADOR_AMBIGUO', 'Há mais de um cliente com esse nome. Digite o WhatsApp de quem indicou.');
  return achados[0]!.id;
}

/**
 * Grava o cliente. `indicadoPor`: o cliente escolhido na lista (`id`) ou o
 * texto digitado (WhatsApp ou nome); `undefined` deixa a indicação como está (importação de planilha).
 */
export async function salvarCliente(tx: Transacao, id: string | null, d: DadosCliente, q: { empresaId: string; usuarioId: string }, indicadoPor?: string | { id: string }): Promise<string> {
  const [mesmoZap] = await tx<{ id: string; nome: string }[]>`select id, nome from pessoa where eh_cliente and whatsapp = ${d.whatsapp} and id is distinct from ${id}::uuid limit 1`;
  if (mesmoZap) throw new ErroDominio('CLIENTE_DUPLICADO', `Já existe o cliente ${mesmoZap.nome} com esse WhatsApp.`);
  if (d.documento) {
    const [mesmoDoc] = await tx<{ nome: string }[]>`select nome from pessoa where documento = ${d.documento} and id is distinct from ${id}::uuid limit 1`;
    if (mesmoDoc) throw new ErroDominio('DOCUMENTO_DUPLICADO', `Esse documento já é de ${mesmoDoc.nome}.`);
  }
  if (id && !UUID.test(id)) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Cliente não encontrado.');
  const indicador = indicadoPor === undefined ? undefined
    : typeof indicadoPor === 'string' ? await acharIndicador(tx, indicadoPor, id) : await conferirIndicador(tx, indicadoPor.id, id);
  let r: { id: string } | undefined;
  if (id) {
    [r] = await tx<{ id: string }[]>`
      update pessoa set nome = ${d.nome}, tipo_pessoa = ${d.tipoPessoa}, documento = ${d.documento}, whatsapp = ${d.whatsapp}, email = ${d.email},
             aniversario = ${d.aniversario}::date, endereco = ${d.endereco}, origem = ${d.origem}, observacao = ${d.observacao},
             indicado_por = case when ${indicador === undefined}::boolean then indicado_por else ${indicador ?? null}::uuid end
       where id = ${id} and eh_cliente returning id`;
    if (!r) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Cliente não encontrado.');
  } else {
    [r] = await tx<{ id: string }[]>`
      insert into pessoa (empresa_id, nome, tipo_pessoa, documento, whatsapp, email, aniversario, endereco, origem, observacao, indicado_por, eh_cliente)
      values (${q.empresaId}, ${d.nome}, ${d.tipoPessoa}, ${d.documento}, ${d.whatsapp}, ${d.email}, ${d.aniversario}::date, ${d.endereco}, ${d.origem}, ${d.observacao},
              ${indicador ?? null}::uuid, true)
      returning id`;
  }
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${id ? 'editar' : 'criar'}, 'pessoa', ${r!.id}, ${tx.json({ nome: d.nome })})`;
  return r!.id;
}

export interface PosVenda {
  marco: MarcoPosVenda; dias: number; clienteId: string; nome: string; whatsapp: string | null; origem: string | null;
  vendaId: string; numero: number; quando: string; produto: string | null; total: Centavos;
}

/**
 * Pós-venda: cada compra entra na lista do marco (7, 15, 30 ou 90 dias) e fica
 * até alguém marcar "Feito" ou chegar o próximo marco (marcoDoPosVenda).
 */
export async function listaPosVenda(tx: Transacao, hoje: string): Promise<PosVenda[]> {
  const ate = Math.max(...Object.values(FIM_DO_MARCO));
  const linhas = await tx<(Omit<PosVenda, 'marco'>)[]>`
    select (${hoje}::date - (v.criado_em at time zone 'America/Sao_Paulo')::date) as dias, p.id as "clienteId", p.nome, p.whatsapp, p.origem,
           v.id as "vendaId", v.numero::int as numero, v.total::int as total,
           to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM') as quando,
           (select vi.descricao from venda_item vi where vi.empresa_id = v.empresa_id and vi.venda_id = v.id order by vi.total desc limit 1) as produto
      from venda v join pessoa p on p.empresa_id = v.empresa_id and p.id = v.cliente_id
     where v.status = 'concluida'
       and (${hoje}::date - (v.criado_em at time zone 'America/Sao_Paulo')::date) between ${MARCOS_POS_VENDA[0]} and ${ate - 1}
     order by dias, p.nome`;
  const feitos = linhas.length ? await tx<{ vendaId: string; marco: number }[]>`
    select venda_id as "vendaId", marco from posvenda_feito where venda_id = any(${linhas.map((l) => l.vendaId)}::uuid[])` : [];
  const feito = new Set(feitos.map((f) => `${f.vendaId}:${f.marco}`));
  return linhas.flatMap((l) => {
    const marco = marcoDoPosVenda(l.dias);
    if (!marco || feito.has(`${l.vendaId}:${marco}`)) return [];
    return [{ ...l, marco, produto: l.produto ? l.produto.split(' · ')[0]! : null }];
  });
}

/** Marca o contato do pós-venda como feito (quem e quando ficam gravados). Marcar de novo não dá erro. */
export async function marcarPosVendaFeito(tx: Transacao, vendaId: string, marco: MarcoPosVenda, empresaId: string): Promise<void> {
  if (!UUID.test(vendaId)) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
  const [v] = await tx<{ id: string }[]>`select id from venda where id = ${vendaId} and status = 'concluida'`;
  if (!v) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
  await tx`insert into posvenda_feito (empresa_id, venda_id, marco) values (${empresaId}, ${vendaId}, ${marco})
           on conflict (empresa_id, venda_id, marco) do nothing`;
}

export interface Aniversariante { id: string; nome: string; whatsapp: string | null; origem: string | null; aniversario: string; dias: number; totalGasto: Centavos }

/** Aniversariantes de hoje até daqui a 30 dias, do mais perto ao mais longe. */
export async function aniversariantes(tx: Transacao, hoje: string): Promise<Aniversariante[]> {
  const linhas = await tx<Omit<Aniversariante, 'dias'>[]>`
    select p.id, p.nome, p.whatsapp, p.origem, to_char(p.aniversario, 'YYYY-MM-DD') as aniversario,
           coalesce((select sum(v.total) from venda v where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida'), 0)::bigint::int as "totalGasto"
      from pessoa p where p.eh_cliente and p.aniversario is not null limit 5000`;
  return linhas
    .map((a) => ({ ...a, dias: diasAteAniversario(a.aniversario, hoje) }))
    .filter((a) => a.dias <= JANELA_ANIVERSARIANTES)
    .sort((a, b) => a.dias - b.dias || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Link de avaliação da loja no Google (mensagem dos 15 dias). */
export async function linkAvaliacao(tx: Transacao): Promise<string | null> {
  const [e] = await tx<{ link: string | null }[]>`select avaliacao_google as link from empresa`;
  return e?.link ?? null;
}

export async function salvarLinkAvaliacao(tx: Transacao, link: string | null, q: { empresaId: string; usuarioId: string }): Promise<void> {
  await tx`update empresa set avaliacao_google = ${link}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'config_avaliacao', 'empresa', ${q.empresaId}, ${tx.json({ link: link !== null })})`;
}
