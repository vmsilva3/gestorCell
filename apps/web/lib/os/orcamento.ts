// Orçamento da OS e cadastro de serviços, na transação do comEmpresa.
import { ErroDominio, situacaoOrcamento, totalOrcamento, type Centavos, type ItemOrcamento, type SituacaoOrcamento, type StatusOs } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';

export interface Quem { empresaId: string; usuarioId: string }
const UUID = /^[0-9a-f-]{36}$/i;

function conferirId(id: string, codigo = 'OS_NAO_ENCONTRADA', texto = 'OS não encontrada.'): void {
  if (!UUID.test(id)) throw new ErroDominio(codigo, texto);
}

export interface Servico { id: string; nome: string; preco: Centavos | null; ativo: boolean }

export async function listarServicos(tx: Transacao, soAtivos: boolean): Promise<Servico[]> {
  const linhas = await tx<Servico[]>`
    select id, nome, preco::int as preco, ativo from servico where ${!soAtivos} or ativo order by ativo desc, lower(nome)`;
  return [...linhas];
}

export async function criarServico(tx: Transacao, d: { nome: string; preco: Centavos | null }, q: Quem): Promise<void> {
  const [existe] = await tx`select 1 from servico where lower(nome) = lower(${d.nome})`;
  if (existe) throw new ErroDominio('SERVICO_DUPLICADO', `Já existe o serviço "${d.nome}".`);
  await tx`insert into servico (empresa_id, nome, preco) values (${q.empresaId}, ${d.nome}, ${d.preco})`;
}

export async function editarServico(tx: Transacao, id: string, d: { nome: string; preco: Centavos | null; ativo: boolean }): Promise<void> {
  conferirId(id, 'SERVICO_NAO_ENCONTRADO', 'Serviço não encontrado.');
  const [outro] = await tx`select 1 from servico where lower(nome) = lower(${d.nome}) and id <> ${id}`;
  if (outro) throw new ErroDominio('SERVICO_DUPLICADO', `Já existe o serviço "${d.nome}".`);
  const r = await tx`update servico set nome = ${d.nome}, preco = ${d.preco}, ativo = ${d.ativo} where id = ${id}`;
  if (r.count === 0) throw new ErroDominio('SERVICO_NAO_ENCONTRADO', 'Serviço não encontrado.');
}

export interface PecaParaOrcamento { id: string; nome: string; categoria: 'acessorio' | 'peca'; preco: Centavos | null; saldo: number }

/** Peças e acessórios do estoque para o orçamento (com o saldo; a peça só sai na entrega). */
export async function buscarPecas(tx: Transacao, texto: string): Promise<PecaParaOrcamento[]> {
  const t = texto.trim().slice(0, 80);
  if (t.length < 2) return [];
  const codigo = t.replace(/\s/g, '').toUpperCase();
  const linhas = await tx<PecaParaOrcamento[]>`
    select p.id, p.nome, p.categoria, p.preco::int as preco,
           coalesce((select sum(quantidade) from produto_saldo s where s.produto_id = p.id), 0)::int as saldo
      from produto p
     where p.ativo and (p.codigo_barras = ${codigo} or p.nome ilike ${`%${escaparLike(t)}%`})
     order by (p.codigo_barras = ${codigo}) desc, (p.categoria = 'peca') desc, lower(p.nome)
     limit 12`;
  return [...linhas];
}

export interface ItemNaOs extends ItemOrcamento { id: string; descricao: string; produtoId: string | null; saldo: number | null }

export interface OrcamentoDaOs {
  itens: ItemNaOs[];
  total: Centavos;
  totalEnviado: Centavos | null;
  situacao: SituacaoOrcamento;
  enviadoEm: string | null;
  aprovadoEm: string | null;
  recusadoEm: string | null;
}

export async function lerOrcamento(tx: Transacao, osId: string): Promise<OrcamentoDaOs | null> {
  if (!UUID.test(osId)) return null;
  const [o] = await tx<{ total: number | null; enviadoEm: string | null; aprovadoEm: string | null; recusadoEm: string | null }[]>`
    select orcamento_total::int as total,
           to_char(orcamento_enviado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "enviadoEm",
           to_char(orcamento_aprovado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "aprovadoEm",
           to_char(orcamento_recusado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "recusadoEm"
      from os where id = ${osId}`;
  if (!o) return null;
  const itens = await tx<ItemNaOs[]>`
    select i.id, i.tipo, i.descricao, i.produto_id as "produtoId", i.quantidade, i.preco_unitario::int as "precoUnitario",
           case when i.produto_id is null then null
                else coalesce((select sum(quantidade) from produto_saldo s where s.produto_id = i.produto_id), 0)::int end as saldo
      from os_orcamento_item i where i.os_id = ${osId} order by i.criado_em, i.id`;
  return {
    itens: [...itens],
    total: totalOrcamento(itens),
    totalEnviado: o.total,
    situacao: situacaoOrcamento(o),
    enviadoEm: o.enviadoEm,
    aprovadoEm: o.aprovadoEm,
    recusadoEm: o.recusadoEm,
  };
}

export type ItemNovo =
  | { tipo: 'servico'; servicoId: string | null; descricao: string; item: ItemOrcamento }
  | { tipo: 'peca'; produtoId: string; item: ItemOrcamento };

/** Inclui um item; a descrição vem do cadastro (serviço avulso usa a digitada). */
export async function incluirItem(tx: Transacao, osId: string, n: ItemNovo, q: Quem): Promise<void> {
  conferirId(osId);
  let descricao: string;
  let servicoId: string | null = null;
  let produtoId: string | null = null;
  if (n.tipo === 'peca') {
    conferirId(n.produtoId, 'PRODUTO_NAO_ENCONTRADO', 'Escolha a peça na busca.');
    const [p] = await tx<{ nome: string }[]>`select nome from produto where id = ${n.produtoId} and ativo`;
    if (!p) throw new ErroDominio('PRODUTO_NAO_ENCONTRADO', 'Escolha a peça na busca.');
    descricao = p.nome;
    produtoId = n.produtoId;
  } else if (n.servicoId) {
    conferirId(n.servicoId, 'SERVICO_NAO_ENCONTRADO', 'Escolha um serviço da lista.');
    const [sv] = await tx<{ nome: string }[]>`select nome from servico where id = ${n.servicoId} and ativo`;
    if (!sv) throw new ErroDominio('SERVICO_NAO_ENCONTRADO', 'Escolha um serviço da lista.');
    descricao = sv.nome;
    servicoId = n.servicoId;
  } else {
    descricao = n.descricao.replace(/\s+/g, ' ').trim();
    if (descricao.length < 2 || descricao.length > 120) throw new ErroDominio('SERVICO_NOME', 'Descreva o serviço (2 a 120 letras).');
  }
  const [os] = await tx`select 1 from os where id = ${osId}`;
  if (!os) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  await tx`insert into os_orcamento_item (empresa_id, os_id, tipo, servico_id, produto_id, descricao, quantidade, preco_unitario)
           values (${q.empresaId}, ${osId}, ${n.tipo}, ${servicoId}, ${produtoId}, ${descricao}, ${n.item.quantidade}, ${n.item.precoUnitario})`;
}

export async function removerItem(tx: Transacao, osId: string, itemId: string): Promise<void> {
  conferirId(osId);
  conferirId(itemId, 'ITEM_NAO_ENCONTRADO', 'Item não encontrado.');
  const r = await tx`delete from os_orcamento_item where id = ${itemId} and os_id = ${osId}`;
  if (r.count === 0) throw new ErroDominio('ITEM_NAO_ENCONTRADO', 'Item não encontrado.');
}

/** Envia: o total vem do core e o banco reconfere com a soma dos itens. */
export async function enviarOrcamento(tx: Transacao, osId: string): Promise<Centavos> {
  const o = await lerOrcamento(tx, osId);
  if (!o) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  await tx`select enviar_orcamento(${osId}, ${o.total})`;
  return o.total;
}

/** A loja registra a resposta que o cliente deu no balcão ou por telefone. */
export async function decidirOrcamento(tx: Transacao, osId: string, decisao: 'aprovado' | 'recusado'): Promise<void> {
  conferirId(osId);
  const [o] = await tx<{ total: number | null; status: StatusOs }[]>`select orcamento_total::int as total, status from os where id = ${osId}`;
  if (!o) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  const nota = decisao === 'aprovado' ? 'Cliente aprovou o orçamento (registrado pela loja)' : 'Cliente recusou o orçamento (registrado pela loja)';
  await tx`select decidir_orcamento(${osId}, ${decisao}, ${o.total}, ${nota})`;
}
