// Orçamento de venda, na transação do comEmpresa.
import { randomBytes } from 'node:crypto';
import { ErroDominio, hojeNoFuso, situacaoDoOrcamentoVenda, validadeDoOrcamento, type Centavos, type ResumoOrcamentoVenda, type SituacaoOrcamentoVenda, type StatusOrcamentoVenda } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { opcoesDaEntrada } from '../entrada/salvar.ts';
import { nomeAparelho } from '../formato.ts';
import { listarMaquininhas } from '../maquininhas/dados.ts';
import { configVenda, itensDoBanco } from '../vendas/dados.ts';
import { retomarCarrinho, type EsperaRetomada, type EstadoPdv, type Quem } from '../vendas/espera.ts';
import type { Permissoes } from '../vendas/regras.ts';
import { montarOrcamento } from './regras.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function salvarOrcamento(tx: Transacao, e: EstadoPdv, dias: number, pode: Permissoes, q: Quem): Promise<{ id: string; numero: number }> {
  const validade = validadeDoOrcamento(hojeNoFuso(), dias);
  const itens = await itensDoBanco(tx, e.linhas);
  const modelos = e.trocas.length === 0 ? [] : (await opcoesDaEntrada(tx)).modelos.map((m) => nomeAparelho({ nome: m.nome, capacidade_gb: m.capacidadeGb, cor: m.cor }));
  const maquininhas = await listarMaquininhas(tx, true);
  const padrao = maquininhas.find((m) => m.padrao) ?? maquininhas[0];
  // o cliente também vem do banco: da tela só se aproveita o id
  let cliente: EstadoPdv['cliente'] = null;
  if (e.cliente) {
    const [c] = await tx<{ id: string; nome: string; whatsapp: string | null; origem: string | null }[]>`
      select id, nome, whatsapp, origem from pessoa where id = ${e.cliente.id} and eh_cliente`;
    if (!c) throw new ErroDominio('CLIENTE_NAO_ENCONTRADO', 'Cliente não encontrado. Escolha de novo.');
    cliente = { ...c };
  }
  const m = montarOrcamento({ ...e, cliente }, itens, modelos, padrao ? { debitoBps: padrao.debitoBps, creditoBps: padrao.creditoBps } : null, await configVenda(tx), pode);
  const token = randomBytes(32).toString('base64url');
  const [o] = await tx<{ id: string; numero: number }[]>`
    insert into orcamento_venda (empresa_id, numero, cliente_id, carrinho, resumo, total, validade, token)
    values (${q.empresaId}, proximo_numero('orcamento'), ${cliente?.id ?? null}, ${tx.json(m.estado as never)}, ${tx.json(m.resumo as never)},
            ${m.resumo.total}, ${validade}, ${token})
    returning id, numero::int as numero`;
  if (!o) throw new Error('orçamento não foi gravado');
  return { id: o.id, numero: o.numero };
}

export interface OrcamentoNaLista {
  id: string;
  numero: number;
  situacao: SituacaoOrcamentoVenda;
  validade: string;
  quando: string;
  vendedor: string | null;
  cliente: { nome: string; whatsapp: string | null } | null;
  total: Centavos;
  resumo: ResumoOrcamentoVenda;
  aceitoEm: string | null;
  venda: { id: string; numero: number; cancelada: boolean } | null;
}

/** Os aceitos pelo cliente primeiro (a loja precisa responder), depois os mais novos. */
export async function listarOrcamentos(tx: Transacao): Promise<OrcamentoNaLista[]> {
  const hoje = hojeNoFuso();
  const linhas = await tx<{
    id: string; numero: number; status: StatusOrcamentoVenda; validade: string; quando: string; vendedor: string | null; clienteNome: string | null;
    clienteWhatsapp: string | null; total: number; resumo: ResumoOrcamentoVenda; aceitoEm: string | null; vendaId: string | null; vendaNumero: number | null; vendaCancelada: boolean;
  }[]>`
    select o.id, o.numero::int as numero, o.status, to_char(o.validade, 'YYYY-MM-DD') as validade,
           to_char(o.criado_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as quando, u.nome as vendedor,
           c.nome as "clienteNome", c.whatsapp as "clienteWhatsapp", o.total, o.resumo,
           to_char(o.aceito_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as "aceitoEm", v.id as "vendaId", v.numero::int as "vendaNumero",
           coalesce(v.status = 'cancelada', false) as "vendaCancelada"
      from orcamento_venda o
      left join usuario u on u.empresa_id = o.empresa_id and u.id = o.criado_por
      left join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
      left join venda v on v.empresa_id = o.empresa_id and v.id = o.venda_id
     order by (o.status = 'aceito') desc, o.criado_em desc limit 100`;
  return linhas.map((o) => ({
    id: o.id, numero: o.numero, situacao: situacaoDoOrcamentoVenda(o.status, o.validade, hoje, o.vendaCancelada), validade: o.validade, quando: o.quando, vendedor: o.vendedor,
    cliente: o.clienteNome ? { nome: o.clienteNome, whatsapp: o.clienteWhatsapp } : null,
    total: Number(o.total), resumo: o.resumo, aceitoEm: o.aceitoEm,
    venda: o.vendaId && o.vendaNumero !== null ? { id: o.vendaId, numero: o.vendaNumero, cancelada: o.vendaCancelada } : null,
  }));
}

/** Quantos clientes tocaram em "Quero comprar" e esperam a loja (o aviso). */
export async function contarAceitos(tx: Transacao): Promise<number> {
  const [r] = await tx<{ n: number }[]>`select count(*)::int as n from orcamento_venda where status = 'aceito'`;
  return r?.n ?? 0;
}

export interface OrcamentoParaEnviar { loja: string; numero: number; cliente: string | null; whatsapp: string | null; validade: string; token: string; resumo: ResumoOrcamentoVenda }

export async function orcamentoParaEnviar(tx: Transacao, id: string): Promise<OrcamentoParaEnviar> {
  const [o] = !UUID.test(id) ? [] : await tx<OrcamentoParaEnviar[]>`
    select e.nome as loja, o.numero::int as numero, c.nome as cliente, c.whatsapp, to_char(o.validade, 'YYYY-MM-DD') as validade, o.token, o.resumo
      from orcamento_venda o join empresa e on e.id = o.empresa_id
      left join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
     where o.id = ${id}`;
  if (!o) throw new ErroDominio('ORCAMENTO_NAO_ENCONTRADO', 'Orçamento não encontrado.');
  return o;
}

/** Token do link do orçamento: o mesmo enquanto o link abre; vencido ou `novo`, troca (o anterior para de abrir). */
export async function tokenDoOrcamento(tx: Transacao, id: string, novo = false): Promise<string> {
  const [o] = !UUID.test(id) ? [] : await tx<{ token: string; aberto: boolean }[]>`
    select token, link_orcamento_aberto(validade, coalesce(token_em, criado_em)) as aberto from orcamento_venda where id = ${id} for update`;
  if (!o) throw new ErroDominio('ORCAMENTO_NAO_ENCONTRADO', 'Orçamento não encontrado.');
  if (o.aberto && !novo) return o.token;
  const token = randomBytes(32).toString('base64url');
  await tx`update orcamento_venda set token = ${token} where id = ${id}`;
  return token;
}

export async function cancelarOrcamento(tx: Transacao, id: string): Promise<void> {
  const r = !UUID.test(id) ? null : await tx`update orcamento_venda set status = 'cancelado' where id = ${id} and status in ('aberto', 'aceito')`;
  if (!r || r.count === 0) throw new ErroDominio('ORCAMENTO_FECHADO', 'Este orçamento já foi vendido ou cancelado.');
}

export interface OrcamentoRetomado extends EsperaRetomada { orcamento: { numero: number; vencido: boolean; precoMudou: boolean } }

/**
 * "Virar venda": o carrinho do orçamento com itens, estoque e preço do banco.
 * Quem não pode editar preço vende pelo preço de hoje; a tela avisa se mudou.
 */
export async function retomarOrcamento(tx: Transacao, id: string, verCusto: boolean, editarPreco: boolean): Promise<OrcamentoRetomado | null> {
  if (!UUID.test(id)) return null;
  const [o] = await tx<{ numero: number; status: StatusOrcamentoVenda; validade: string; carrinho: unknown; resumo: ResumoOrcamentoVenda }[]>`
    select numero::int as numero, status, to_char(validade, 'YYYY-MM-DD') as validade, carrinho, resumo
      from orcamento_venda where id = ${id} and status in ('aberto', 'aceito')`;
  if (!o) return null;
  const original = (o.carrinho as EstadoPdv).linhas;
  const r = await retomarCarrinho(tx, id, o.carrinho, verCusto);
  const precoMudou = !editarPreco && r.itens.some((i) => {
    const n = original.findIndex((l) => l.tipo === i.tipo && l.id === i.id);
    return n >= 0 && o.resumo.itens[n]?.preco !== i.preco;
  });
  return { ...r, orcamento: { numero: o.numero, vencido: o.validade < hojeNoFuso(), precoMudou } };
}
