// Clientes: lista, ficha 360º, cadastro, pós-venda e aniversariantes.
import {
  aniversarioNoPeriodo, cnpjValido, diasAteAniversario, ErroDominio, lerAniversario, lerCpf, lerWhatsapp, MARCOS_POS_VENDA,
  type Centavos, type MarcoPosVenda, type PeriodoAniversario,
} from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';

const UUID = /^[0-9a-f-]{36}$/i;

export interface ClienteNaLista { id: string; nome: string; whatsapp: string | null; totalGasto: Centavos; ultimaCompra: string | null; devendo: Centavos }

export async function listarClientes(tx: Transacao, busca: string): Promise<ClienteNaLista[]> {
  const t = busca.trim().slice(0, 80);
  const digitos = t.replace(/\D/g, '');
  const padrao = t ? `%${escaparLike(t)}%` : null;
  const linhas = await tx<ClienteNaLista[]>`
    select p.id, p.nome, p.whatsapp,
           coalesce((select sum(v.total) from venda v where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida'), 0)::bigint::int as "totalGasto",
           (select to_char(max(v.criado_em) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') from venda v where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida') as "ultimaCompra",
           coalesce((select sum(l.valor - l.valor_pago) from lancamento l where l.empresa_id = p.empresa_id and l.pessoa_id = p.id
                      and l.crediario and l.pago_em is null and l.cancelado_em is null), 0)::bigint::int as devendo
      from pessoa p
     where p.eh_cliente and (${padrao}::text is null or p.nome ilike ${padrao} or (length(${digitos}) >= 4 and (p.whatsapp like ${`%${digitos}%`} or p.documento like ${`%${digitos}%`})))
     order by lower(p.nome) limit 300`;
  return [...linhas];
}

export interface DadosCliente {
  nome: string; tipoPessoa: 'PF' | 'PJ'; documento: string | null; whatsapp: string | null; email: string | null;
  aniversario: string | null; endereco: string | null; origem: string | null; observacao: string | null;
}

export interface FichaCliente extends DadosCliente {
  id: string; criadoEm: string; limite: Centavos | null; totalGasto: Centavos; devendo: Centavos;
  compras: { id: string; numero: number; quando: string; total: Centavos; status: string }[];
  aparelhos: { descricao: string; quando: string; garantiaFim: string | null }[];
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
    select vi.descricao, to_char(v.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as quando, to_char(vi.garantia_fim, 'DD/MM/YYYY') as "garantiaFim"
      from venda_item vi join venda v on v.empresa_id = vi.empresa_id and v.id = vi.venda_id
     where v.cliente_id = ${id} and v.status = 'concluida' and vi.item_id is not null order by v.criado_em desc limit 50`;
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
    select coalesce((select sum(total) from venda where cliente_id = ${id} and status = 'concluida'), 0)::bigint::int as total,
           coalesce((select sum(valor - valor_pago) from lancamento where pessoa_id = ${id} and crediario and pago_em is null and cancelado_em is null), 0)::bigint::int as devendo`;
  return { ...p, compras: [...compras], aparelhos: [...aparelhos], os: [...os], garantiasAtivas: [...garantias], totalGasto: t?.total ?? 0, devendo: t?.devendo ?? 0 };
}

/** Confere e normaliza o que veio do formulário. Nome e WhatsApp obrigatórios. */
export function lerDadosCliente(f: Record<string, string>, hoje: string): DadosCliente {
  const nome = (f.nome ?? '').replace(/\s+/g, ' ').trim();
  if (nome.length < 2 || nome.length > 160) throw new ErroDominio('NOME_INVALIDO', 'Informe o nome do cliente.');
  if (!(f.whatsapp ?? '').trim()) throw new ErroDominio('WHATSAPP_OBRIGATORIO', 'Informe o WhatsApp do cliente.');
  const tipoPessoa = f.tipoPessoa === 'PJ' ? 'PJ' : 'PF';
  const docTexto = (f.documento ?? '').trim();
  let documento: string | null = null;
  if (docTexto) {
    if (tipoPessoa === 'PF') documento = lerCpf(docTexto);
    else {
      const d = docTexto.replace(/[.\-/\s]/g, '').toUpperCase();
      if (!cnpjValido(d)) throw new ErroDominio('CNPJ_INVALIDO', 'CNPJ inválido. Confira os números e letras.');
      documento = d;
    }
  }
  const email = (f.email ?? '').trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroDominio('EMAIL_INVALIDO', 'E-mail inválido.');
  const limpo = (v: string | undefined, max: number) => (v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;
  return {
    nome, tipoPessoa, documento, whatsapp: lerWhatsapp(f.whatsapp ?? ''), email: email || null,
    aniversario: lerAniversario(f.aniversario ?? '', hoje), endereco: limpo(f.endereco, 200), origem: limpo(f.origem, 60), observacao: limpo(f.observacao, 500),
  };
}

export async function salvarCliente(tx: Transacao, id: string | null, d: DadosCliente, q: { empresaId: string; usuarioId: string }): Promise<string> {
  const [mesmoZap] = await tx<{ id: string; nome: string }[]>`select id, nome from pessoa where eh_cliente and whatsapp = ${d.whatsapp} and id is distinct from ${id}::uuid limit 1`;
  if (mesmoZap) throw new ErroDominio('CLIENTE_DUPLICADO', `Já existe o cliente ${mesmoZap.nome} com esse WhatsApp.`);
  if (d.documento) {
    const [mesmoDoc] = await tx<{ nome: string }[]>`select nome from pessoa where documento = ${d.documento} and id is distinct from ${id}::uuid limit 1`;
    if (mesmoDoc) throw new ErroDominio('DOCUMENTO_DUPLICADO', `Esse documento já é de ${mesmoDoc.nome}.`);
  }
  let r: { id: string } | undefined;
  if (id) {
    if (!UUID.test(id)) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Cliente não encontrado.');
    [r] = await tx<{ id: string }[]>`
      update pessoa set nome = ${d.nome}, tipo_pessoa = ${d.tipoPessoa}, documento = ${d.documento}, whatsapp = ${d.whatsapp}, email = ${d.email},
             aniversario = ${d.aniversario}::date, endereco = ${d.endereco}, origem = ${d.origem}, observacao = ${d.observacao}
       where id = ${id} and eh_cliente returning id`;
    if (!r) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Cliente não encontrado.');
  } else {
    [r] = await tx<{ id: string }[]>`
      insert into pessoa (empresa_id, nome, tipo_pessoa, documento, whatsapp, email, aniversario, endereco, origem, observacao, eh_cliente)
      values (${q.empresaId}, ${d.nome}, ${d.tipoPessoa}, ${d.documento}, ${d.whatsapp}, ${d.email}, ${d.aniversario}::date, ${d.endereco}, ${d.origem}, ${d.observacao}, true)
      returning id`;
  }
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${id ? 'editar' : 'criar'}, 'pessoa', ${r!.id}, ${tx.json({ nome: d.nome })})`;
  return r!.id;
}

export interface PosVenda { marco: MarcoPosVenda; clienteId: string; nome: string; whatsapp: string | null; vendaId: string; numero: number; produto: string | null; total: Centavos }

/** Quem comprou exatamente há 7, 15, 30 e 90 dias (pela data da venda em São Paulo). */
export async function listaPosVenda(tx: Transacao, hoje: string): Promise<PosVenda[]> {
  const linhas = await tx<(Omit<PosVenda, 'marco'> & { dias: number })[]>`
    select (${hoje}::date - (v.criado_em at time zone 'America/Sao_Paulo')::date) as dias, p.id as "clienteId", p.nome, p.whatsapp,
           v.id as "vendaId", v.numero::int as numero, v.total::int as total,
           (select vi.descricao from venda_item vi where vi.empresa_id = v.empresa_id and vi.venda_id = v.id order by vi.total desc limit 1) as produto
      from venda v join pessoa p on p.empresa_id = v.empresa_id and p.id = v.cliente_id
     where v.status = 'concluida' and (${hoje}::date - (v.criado_em at time zone 'America/Sao_Paulo')::date) = any(${[...MARCOS_POS_VENDA]}::int[])
     order by dias, p.nome`;
  return linhas.map(({ dias, ...l }) => ({ ...l, marco: dias as MarcoPosVenda, produto: l.produto ? l.produto.split(' · ')[0]! : null }));
}

export interface Aniversariante { id: string; nome: string; whatsapp: string | null; aniversario: string; dias: number; totalGasto: Centavos }

export async function aniversariantes(tx: Transacao, hoje: string, periodo: PeriodoAniversario): Promise<Aniversariante[]> {
  const linhas = await tx<Omit<Aniversariante, 'dias'>[]>`
    select p.id, p.nome, p.whatsapp, to_char(p.aniversario, 'YYYY-MM-DD') as aniversario,
           coalesce((select sum(v.total) from venda v where v.empresa_id = p.empresa_id and v.cliente_id = p.id and v.status = 'concluida'), 0)::bigint::int as "totalGasto"
      from pessoa p where p.eh_cliente and p.aniversario is not null limit 2000`;
  return linhas
    .filter((a) => aniversarioNoPeriodo(a.aniversario, hoje, periodo))
    .map((a) => ({ ...a, dias: diasAteAniversario(a.aniversario, hoje) }))
    .sort((a, b) => (periodo === 'mes' ? a.aniversario.slice(8) < b.aniversario.slice(8) ? -1 : 1 : a.dias - b.dias));
}
