// OS, na transação do comEmpresa. A senha chega aqui já cifrada.
import { randomBytes } from 'node:crypto';
import { ErroDominio, itensDoRegistro, lerMotivoCancelamento, type ChecklistOs, type StatusOs, type TipoOs, type TipoSenha } from '@gestorcell/core';
import type { EntregaPublica, Transacao } from '../db/acesso.ts';
import { checklistDaLoja } from '../checklist/dados.ts';
import { lojaPrincipal } from '../produtos/dados.ts';
import { enviarOrcamento, incluirItem } from './orcamento.ts';
import type { NovaOs } from './regras.ts';

export interface Quem { empresaId: string; usuarioId: string }
const UUID = /^[0-9a-f-]{36}$/i;

/** O que se sabe de um aparelho pelo IMEI ou série: do estoque ou de OS anteriores. */
export interface AparelhoConhecido {
  itemId: string | null;
  modeloId: string | null;
  aparelho: string;
  osAnteriores: { numero: number; status: StatusOs; quando: string }[];
}


export async function aparelhoPorCodigo(tx: Transacao, codigo: string): Promise<AparelhoConhecido | null> {
  const c = codigo.replace(/[\s.-]/g, '').toUpperCase();
  if (c.length < 6) return null;
  const [item] = await tx<{ itemId: string; modeloId: string; aparelho: string }[]>`
    select i.id as "itemId", i.modelo_id as "modeloId",
           m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as aparelho
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.imei1 = ${c} or i.imei2 = ${c} or i.serial = ${c}
     order by i.criado_em desc limit 1`;
  const anteriores = await tx<{ numero: number; status: StatusOs; quando: string; aparelho: string; modeloId: string | null }[]>`
    select numero::int as numero, status, to_char(criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as quando, aparelho, modelo_id as "modeloId"
      from os where imei = ${c} or serial = ${c} order by criado_em desc limit 10`;
  if (!item && anteriores.length === 0) return null;
  return {
    itemId: item?.itemId ?? null,
    modeloId: item?.modeloId ?? anteriores[0]?.modeloId ?? null,
    aparelho: item?.aparelho ?? anteriores[0]!.aparelho,
    osAnteriores: anteriores.map(({ numero, status, quando }) => ({ numero, status, quando })),
  };
}

/** OS aberta pela ficha do aparelho ("Abrir OS de garantia"): IMEI ou série e o cliente da última venda. */
export interface InicioOsAparelho { codigo: string; aparelho: string; cliente: { id: string; nome: string; whatsapp: string | null; origem: string | null } | null }

export async function inicioOsDoAparelho(tx: Transacao, itemId: string): Promise<InicioOsAparelho | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId)) return null;
  const [r] = await tx<{ codigo: string | null; aparelho: string; clienteId: string | null; nome: string | null; whatsapp: string | null; origem: string | null }[]>`
    select coalesce(i.imei1, i.serial) as codigo,
           m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as aparelho,
           p.id as "clienteId", p.nome, p.whatsapp, p.origem
      from item_serializado i
      join modelo m on m.id = i.modelo_id
      left join lateral (
        select v.cliente_id from venda_item vi join venda v on v.empresa_id = vi.empresa_id and v.id = vi.venda_id
         where vi.empresa_id = i.empresa_id and vi.item_id = i.id and v.status = 'concluida'
         order by v.criado_em desc limit 1) u on true
      left join pessoa p on p.empresa_id = i.empresa_id and p.id = u.cliente_id
     where i.id = ${itemId}`;
  if (!r) return null;
  return {
    codigo: r.codigo ?? '',
    aparelho: r.aparelho,
    cliente: r.clienteId ? { id: r.clienteId, nome: r.nome ?? '', whatsapp: r.whatsapp, origem: r.origem } : null,
  };
}

export async function abrirOs(tx: Transacao, os: NovaOs, senhaCifrada: string | null, q: Quem): Promise<{ id: string; numero: number }> {
  let origem: string | null = null;
  if (os.tipo === 'garantia') {
    const [o] = await tx<{ id: string }[]>`select id from os where numero = ${os.osOrigemNumero}`;
    if (!o) throw new ErroDominio('OS_ORIGEM_NAO_ENCONTRADA', `Não achei a OS ${os.osOrigemNumero} desta loja.`);
    origem = o.id;
  }
  if (os.modeloId) {
    const [m] = await tx`select 1 from modelo where id = ${os.modeloId}`;
    if (!m) throw new ErroDominio('MODELO_NAO_ENCONTRADO', 'Modelo não encontrado no catálogo.');
  }
  const loja = await lojaPrincipal(tx);
  const [r] = await tx<{ id: string; numero: number }[]>`
    insert into os (empresa_id, loja_id, numero, tipo, os_origem_id, cliente_id, item_id, modelo_id, aparelho, imei, serial, defeitos,
                    relato, checklist, senha_tipo, senha_cifrada, acessorios, risco, previsao, tecnico_id)
    values (${q.empresaId}, ${loja}, proximo_numero('os'), ${os.tipo}, ${origem}, ${os.clienteId}, ${os.itemId}, ${os.modeloId}, ${os.aparelho},
            ${os.imei}, ${os.serial}, ${os.defeitos}::text[], ${os.relato}, ${tx.json(os.checklist)}, ${os.senha.tipo}, ${senhaCifrada},
            ${os.acessorios}, ${os.risco}, ${os.previsao}, ${os.tecnicoId})
    returning id, numero::int as numero`;
  if (!r) throw new Error('OS não foi gravada');
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'criar', 'os', ${r.id}, ${tx.json({ numero: r.numero, tipo: os.tipo })})`;
  return r;
}

/**
 * Nova OS em 3 passos, numa transação só: abre e, se o passo Orçamento veio
 * preenchido, inclui os itens e envia (a OS já fica aguardando aprovação).
 */
export async function abrirOsComOrcamento(tx: Transacao, os: NovaOs, senhaCifrada: string | null, q: Quem): Promise<{ id: string; numero: number }> {
  const aberta = await abrirOs(tx, os, senhaCifrada, q);
  for (const item of os.orcamento) await incluirItem(tx, aberta.id, item, q);
  if (os.orcamento.length > 0) await enviarOrcamento(tx, aberta.id);
  return aberta;
}

export interface OsNaLista {
  id: string; numero: number; status: StatusOs; tipo: TipoOs; cliente: string; aparelho: string; quando: string; previsao: string | null; tecnico: string | null;
  /** Para o cartão do quadro: previsão e dia da última mudança de situação em AAAA-MM-DD, e o defeito em uma linha. */
  previsaoIso: string | null; desde: string; defeito: string;
}

export async function listarOs(tx: Transacao, status: StatusOs | 'abertas' | 'todas'): Promise<OsNaLista[]> {
  const linhas = await tx<OsNaLista[]>`
    select o.id, o.numero::int as numero, o.status, o.tipo, c.nome as cliente, o.aparelho,
           to_char(o.criado_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as quando, to_char(o.previsao, 'DD/MM') as previsao, u.nome as tecnico,
           to_char(o.previsao, 'YYYY-MM-DD') as "previsaoIso",
           to_char(coalesce((select max(h.criado_em) from os_historico h where h.empresa_id = o.empresa_id and h.os_id = o.id and h.status_para is not null), o.criado_em)
                   at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as desde,
           coalesce(nullif(array_to_string(o.defeitos, ', '), ''), left(o.relato, 80), '') as defeito
      from os o join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
      left join usuario u on u.empresa_id = o.empresa_id and u.id = o.tecnico_id
     where ${status} = 'todas' or (${status} = 'abertas' and o.status not in ('entregue', 'sem_conserto', 'cancelada')) or o.status = ${status}
     order by o.criado_em desc limit 200`;
  return [...linhas];
}

/** Números do topo do quadro. `faturado` só para quem vê faturamento (null para os outros). */
export interface ResumoAssistencia { abertas: number; aguardandoAprovacao: number; entregasHoje: number; faturadoMes: number | null }

export async function resumoAssistencia(tx: Transacao, hoje: string, verFaturamento: boolean): Promise<ResumoAssistencia> {
  const [r] = await tx<{ abertas: number; aguardando: number; hoje: number }[]>`
    select count(*) filter (where status not in ('entregue', 'sem_conserto', 'cancelada'))::int as abertas,
           count(*) filter (where status = 'aguardando_aprovacao')::int as aguardando,
           count(*) filter (where status not in ('entregue', 'sem_conserto', 'cancelada') and previsao = ${hoje}::date)::int as hoje
      from os`;
  let faturadoMes: number | null = null;
  if (verFaturamento) {
    // serviços cobrados na entrega das OS deste mês (linhas sem aparelho nem produto), sem as vendas canceladas
    const [f] = await tx<{ total: number }[]>`
      select coalesce(sum(vi.total), 0)::bigint::int as total
        from os o
        join venda v on v.empresa_id = o.empresa_id and v.id = o.venda_id
        join venda_item vi on vi.empresa_id = v.empresa_id and vi.venda_id = v.id
       where v.status = 'concluida' and vi.item_id is null and vi.produto_id is null
         and v.criado_em >= (date_trunc('month', ${hoje}::date)::timestamp at time zone 'America/Sao_Paulo')
         and v.criado_em < ((date_trunc('month', ${hoje}::date) + interval '1 month')::timestamp at time zone 'America/Sao_Paulo')`;
    faturadoMes = f?.total ?? 0;
  }
  return { abertas: r?.abertas ?? 0, aguardandoAprovacao: r?.aguardando ?? 0, entregasHoje: r?.hoje ?? 0, faturadoMes };
}

export interface OsNaTela {
  id: string; numero: number; tipo: TipoOs; origemNumero: number | null; status: StatusOs; quando: string; criadoPor: string | null;
  cliente: { id: string; nome: string; whatsapp: string | null };
  itemId: string | null; aparelho: string; imei: string | null; serial: string | null;
  defeitos: string[]; relato: string | null; checklist: ChecklistOs; senhaTipo: TipoSenha;
  /** Itens do checklist da loja conferidos nesta OS, na ordem (Configurações). */
  checklistItens: { chave: string; rotulo: string }[];
  acessorios: string | null; risco: string | null; previsao: string | null; previsaoIso: string | null; tecnico: string | null; tecnicoId: string | null;
  historico: { quando: string; de: StatusOs | null; para: StatusOs | null; nota: string | null; quem: string | null }[];
  vendaId: string | null;
  entrega: EntregaPublica | null;
}

export async function lerOs(tx: Transacao, id: string): Promise<OsNaTela | null> {
  if (!UUID.test(id)) return null;
  const [o] = await tx<(Omit<OsNaTela, 'cliente' | 'historico' | 'checklistItens'> & { clienteId: string; clienteNome: string; clienteWhatsapp: string | null })[]>`
    select o.id, o.numero::int as numero, o.tipo, origem.numero::int as "origemNumero", o.status,
           to_char(o.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando, uc.nome as "criadoPor",
           c.id as "clienteId", c.nome as "clienteNome", c.whatsapp as "clienteWhatsapp",
           o.item_id as "itemId", o.aparelho, o.imei, o.serial, o.defeitos, o.relato, o.checklist, o.senha_tipo as "senhaTipo",
           o.acessorios, o.risco, to_char(o.previsao, 'DD/MM/YYYY') as previsao, to_char(o.previsao, 'YYYY-MM-DD') as "previsaoIso",
           ut.nome as tecnico, o.tecnico_id as "tecnicoId", o.venda_id as "vendaId", os_entrega_json(o.id) as entrega
      from os o
      join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
      left join os origem on origem.empresa_id = o.empresa_id and origem.id = o.os_origem_id
      left join usuario uc on uc.empresa_id = o.empresa_id and uc.id = o.criado_por
      left join usuario ut on ut.empresa_id = o.empresa_id and ut.id = o.tecnico_id
     where o.id = ${id}`;
  if (!o) return null;
  const historico = await tx<OsNaTela['historico']>`
    select to_char(h.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando, h.status_de as de, h.status_para as para, h.nota, u.nome as quem
      from os_historico h left join usuario u on u.empresa_id = h.empresa_id and u.id = h.usuario_id
     where h.os_id = ${id} order by h.id`;
  const checklistItens = itensDoRegistro(await checklistDaLoja(tx, 'os'), o.checklist).map((i) => ({ chave: i.chave, rotulo: i.rotulo }));
  const { clienteId, clienteNome, clienteWhatsapp, ...resto } = o;
  return { ...resto, checklistItens, cliente: { id: clienteId, nome: clienteNome, whatsapp: clienteWhatsapp }, historico: [...historico] };
}

/** Senha cifrada para o servidor decifrar; quem viu fica na auditoria. */
export async function senhaCifradaDaOs(tx: Transacao, id: string, q: Quem): Promise<string | null> {
  if (!UUID.test(id)) return null;
  const [o] = await tx<{ s: string | null }[]>`select senha_cifrada as s from os where id = ${id}`;
  if (!o?.s) return null;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id) values (${q.empresaId}, ${q.usuarioId}, 'ver_senha', 'os', ${id})`;
  return o.s;
}

/** Token do link de acompanhamento: reaproveita enquanto o link abre; vencido ou `novo`, troca (o anterior para de abrir). */
export async function tokenDaOs(tx: Transacao, id: string, novo = false): Promise<string> {
  if (!UUID.test(id)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  const [o] = await tx<{ token: string | null; aberto: boolean }[]>`
    select acompanhar_token as token, link_os_aberto(status, atualizado_em, coalesce(acompanhar_token_em, criado_em)) as aberto
      from os where id = ${id} for update`;
  if (!o) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  if (o.token && o.aberto && !novo) return o.token;
  const token = randomBytes(32).toString('base64url');
  await tx`update os set acompanhar_token = ${token} where id = ${id}`;
  return token;
}

export async function tecnicosDaLoja(tx: Transacao): Promise<{ id: string; nome: string }[]> {
  const linhas = await tx<{ id: string; nome: string }[]>`
    select u.id, u.nome from usuario u join perfil p on p.empresa_id = u.empresa_id and p.id = u.perfil_id
     where u.ativo and 'os.criar' = any(p.permissoes) order by lower(u.nome)`;
  return [...linhas];
}

export async function diasRetirada(tx: Transacao): Promise<number> {
  const [e] = await tx<{ d: number }[]>`select os_dias_retirada as d from empresa`;
  return e?.d ?? 90;
}

/** Muda a situação (o banco confere a transição e grava no histórico com a nota). */
export async function mudarStatusOs(tx: Transacao, id: string, para: StatusOs, nota: string): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  await tx`select mudar_status_os(${id}, ${para}, ${nota.replace(/\s+/g, ' ').trim().slice(0, 1000) || null})`;
}

/** Cancela a OS com o motivo (histórico e auditoria pela função do banco). */
export async function cancelarOs(tx: Transacao, id: string, motivo: string): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  await tx`select cancelar_os(${id}, ${lerMotivoCancelamento(motivo)})`;
}

/** Anotação interna: só a equipe vê; fica no histórico (não se apaga). */
export async function anotarOs(tx: Transacao, id: string, nota: string, q: Quem): Promise<void> {
  const texto = nota.replace(/\r\n/g, '\n').trim().slice(0, 1000);
  if (!texto) throw new ErroDominio('NOTA_VAZIA', 'Escreva a anotação.');
  if (!UUID.test(id)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  const [o] = await tx`select 1 from os where id = ${id}`;
  if (!o) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  await tx`insert into os_historico (empresa_id, os_id, nota) values (${q.empresaId}, ${id}, ${texto})`;
}

/** Técnico e previsão; a mudança vai para o histórico como anotação. */
export async function atualizarOs(tx: Transacao, id: string, d: { tecnicoId: string | null; previsao: string | null }, q: Quem): Promise<void> {
  if (!UUID.test(id)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  if (d.tecnicoId) {
    const [t] = await tx`select 1 from usuario where id = ${d.tecnicoId} and ativo`;
    if (!t) throw new ErroDominio('TECNICO_INVALIDO', 'Escolha um técnico ativo da loja.');
  }
  const [antes] = await tx<{ tecnico: string | null; previsao: string | null; status: StatusOs }[]>`
    select u.nome as tecnico, to_char(o.previsao, 'DD/MM/YYYY') as previsao, o.status
      from os o left join usuario u on u.empresa_id = o.empresa_id and u.id = o.tecnico_id where o.id = ${id} for update of o`;
  if (!antes) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  if (antes.status === 'entregue') throw new ErroDominio('OS_ENTREGUE', 'OS entregue não muda mais.');
  if (antes.status === 'cancelada') throw new ErroDominio('OS_CANCELADA', 'OS cancelada não muda mais.');
  const [depois] = await tx<{ tecnico: string | null; previsao: string | null }[]>`
    update os set tecnico_id = ${d.tecnicoId}, previsao = ${d.previsao} where id = ${id}
    returning (select nome from usuario where id = ${d.tecnicoId}) as tecnico, to_char(previsao, 'DD/MM/YYYY') as previsao`;
  const partes: string[] = [];
  if ((antes.tecnico ?? null) !== (depois?.tecnico ?? null)) partes.push(`Técnico: ${depois?.tecnico ?? 'a definir'}`);
  if ((antes.previsao ?? null) !== (depois?.previsao ?? null)) partes.push(`Previsão: ${depois?.previsao ?? 'sem data'}`);
  if (partes.length) await tx`insert into os_historico (empresa_id, os_id, nota) values (${q.empresaId}, ${id}, ${partes.join(' · ')})`;
}
