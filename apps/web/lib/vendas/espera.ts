// Venda em espera: o carrinho guardado para retomar (o orçamento com link fica em lib/orcamentos).
// Não reserva estoque; ao retomar, os itens vêm do banco de novo.
import { ErroDominio, lerCustosVenda, type Centavos, type CustoVenda } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import type { ItemParaVenda } from './dados.ts';

export interface Quem { empresaId: string; usuarioId: string }

/** O que a tela do PDV guarda (sem custo: ele vem do banco ao retomar). */
export interface EstadoPdv {
  linhas: { tipo: 'aparelho' | 'produto'; id: string; quantidade: number; precoTexto: string }[];
  descTipo: 'valor' | 'percentual';
  descTexto: string;
  cliente: { id: string; nome: string; whatsapp: string | null; origem: string | null } | null;
  trocas: unknown[];
  observacao: string;
  /** Custos da venda (brinde, frete); só vão à tela de quem vê custo e lucro. */
  custos?: CustoVenda[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Lê o estado que veio do navegador, só com o que o PDV usa. */
export function lerEstadoPdv(bruto: unknown): EstadoPdv {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  const linhas = (Array.isArray(o.linhas) ? o.linhas : []).slice(0, 100).flatMap((l: unknown) => {
    const x = (l ?? {}) as Record<string, unknown>;
    if (typeof x.id !== 'string' || !UUID.test(x.id)) return [];
    const q = typeof x.quantidade === 'number' && Number.isSafeInteger(x.quantidade) && x.quantidade > 0 ? x.quantidade : 1;
    return [{ tipo: x.tipo === 'produto' ? 'produto' as const : 'aparelho' as const, id: x.id, quantidade: q, precoTexto: texto(x.precoTexto, 20) }];
  });
  if (linhas.length === 0) throw new ErroDominio('VENDA_VAZIA', 'Adicione pelo menos um item antes de guardar.');
  const c = (o.cliente ?? null) as Record<string, unknown> | null;
  const cliente = c && typeof c.id === 'string' && UUID.test(c.id)
    ? { id: c.id, nome: texto(c.nome, 160), whatsapp: typeof c.whatsapp === 'string' ? c.whatsapp.slice(0, 13) : null, origem: typeof c.origem === 'string' ? c.origem.slice(0, 60) : null }
    : null;
  const custos = lerCustosVenda(o.custos);
  return {
    linhas,
    descTipo: o.descTipo === 'percentual' ? 'percentual' : 'valor',
    descTexto: texto(o.descTexto, 20),
    cliente,
    trocas: (Array.isArray(o.trocas) ? o.trocas : []).slice(0, 5),
    observacao: texto(o.observacao, 500),
    ...(custos.length > 0 ? { custos } : {}),
  };
}

export async function guardarEspera(tx: Transacao, estado: EstadoPdv, total: Centavos, q: Quem): Promise<string> {
  const quando = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date());
  const descricao = estado.cliente ? `${estado.cliente.nome} · ${quando}` : `Sem cliente · ${quando}`;
  const [e] = await tx<{ id: string }[]>`
    insert into venda_espera (empresa_id, descricao, cliente_id, total, carrinho)
    values (${q.empresaId}, ${descricao.slice(0, 120)}, ${estado.cliente?.id ?? null}, ${Math.max(0, total)}, ${tx.json(estado as never)})
    returning id`;
  if (!e) throw new Error('venda em espera não foi gravada');
  return e.id;
}

export interface EsperaNaLista { id: string; descricao: string; total: Centavos; quem: string | null; itens: number }

export async function listarEsperas(tx: Transacao): Promise<EsperaNaLista[]> {
  const linhas = await tx<EsperaNaLista[]>`
    select e.id, e.descricao, e.total, u.nome as quem, jsonb_array_length(e.carrinho -> 'linhas') as itens
      from venda_espera e left join usuario u on u.empresa_id = e.empresa_id and u.id = e.criado_por
     order by e.criado_em desc limit 30`;
  return [...linhas];
}

export async function descartarEspera(tx: Transacao, id: string): Promise<void> {
  if (!UUID.test(id)) return;
  await tx`delete from venda_espera where id = ${id}`;
}

/** Itens à venda pelos ids, como a busca devolve (com custo só para quem pode ver). */
async function itensPorIds(tx: Transacao, aparelhos: string[], produtos: string[], verCusto: boolean): Promise<ItemParaVenda[]> {
  const a = aparelhos.length === 0 ? [] : await tx<(ItemParaVenda & { custo: number })[]>`
    select 'aparelho' as tipo, i.id,
           m.nome || coalesce(' ' || case when m.capacidade_gb >= 1024 then (m.capacidade_gb / 1024) || ' TB' else m.capacidade_gb || ' GB' end, '') || coalesce(' ' || m.cor, '') as descricao,
           coalesce('IMEI ' || i.imei1, 'Série ' || i.serial, 'IMEI pendente') || ' · ' || i.condicao || coalesce(' · bateria ' || i.bateria || '%', '') as detalhe,
           i.preco, (i.custo + i.custo_extra) as custo, null::int as saldo, i.status, (i.imei1 is null and i.serial is null) as pendente
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.id = any(${aparelhos}::uuid[]) and i.status in ('disponivel', 'reservado')`;
  const p = produtos.length === 0 ? [] : await tx<(ItemParaVenda & { custo: number })[]>`
    select 'produto' as tipo, p.id, p.nome as descricao, coalesce('Código ' || p.codigo_barras, 'Sem código') as detalhe,
           p.preco, p.custo_medio as custo, coalesce((select sum(quantidade) from produto_saldo s where s.produto_id = p.id), 0)::int as saldo, null as status, false as pendente
      from produto p where p.id = any(${produtos}::uuid[]) and p.ativo`;
  return [...a, ...p].map((i) => ({ ...i, custo: verCusto ? i.custo : null }));
}

export interface EsperaRetomada {
  id: string;
  estado: EstadoPdv;
  itens: ItemParaVenda[];
  /** Itens guardados que não estão mais à venda (vendidos, baixados, sem estoque). */
  indisponiveis: number;
}

export async function retomarEspera(tx: Transacao, id: string, verCusto: boolean): Promise<EsperaRetomada | null> {
  if (!UUID.test(id)) return null;
  const [e] = await tx<{ carrinho: unknown }[]>`select carrinho from venda_espera where id = ${id}`;
  return e ? retomarCarrinho(tx, id, e.carrinho, verCusto) : null;
}

/** Custos guardados na espera ou no orçamento, lidos no servidor (a tela de quem não vê custo não os recebe). */
export async function custosGuardados(tx: Transacao, esperaId: string | null, orcamentoId: string | null): Promise<CustoVenda[]> {
  const id = orcamentoId ?? esperaId;
  if (id === null || !UUID.test(id)) return [];
  const [r] = orcamentoId !== null
    ? await tx<{ custos: unknown }[]>`select carrinho -> 'custos' as custos from orcamento_venda where id = ${id}`
    : await tx<{ custos: unknown }[]>`select carrinho -> 'custos' as custos from venda_espera where id = ${id}`;
  return lerCustosVenda(r?.custos);
}

/** Carrinho guardado (espera ou orçamento) com os itens do banco, só o que ainda está à venda. */
export async function retomarCarrinho(tx: Transacao, id: string, carrinho: unknown, verCusto: boolean): Promise<EsperaRetomada> {
  const { custos, ...estado } = lerEstadoPdv(carrinho);
  const itens = await itensPorIds(tx,
    estado.linhas.filter((l) => l.tipo === 'aparelho').map((l) => l.id),
    estado.linhas.filter((l) => l.tipo === 'produto').map((l) => l.id), verCusto);
  const disponiveis = estado.linhas.filter((l) => itens.some((i) => i.tipo === l.tipo && i.id === l.id && (i.tipo === 'aparelho' || (i.saldo ?? 0) > 0)));
  return { id, estado: { ...estado, linhas: disponiveis, ...(verCusto && custos ? { custos } : {}) }, itens, indisponiveis: estado.linhas.length - disponiveis.length };
}

/**
 * Venda nova já preenchida pelos atalhos da ficha do aparelho ("Nova venda com
 * este aparelho") e do cliente ("Vender para este cliente"). Não é espera
 * guardada: o id vem vazio. Aparelho que não está à venda fica de fora.
 */
export async function prepararVenda(tx: Transacao, p: { aparelho?: string | undefined; cliente?: string | undefined }, verCusto: boolean): Promise<EsperaRetomada | null> {
  const aparelho = p.aparelho && UUID.test(p.aparelho) ? p.aparelho : null;
  const clienteId = p.cliente && UUID.test(p.cliente) ? p.cliente : null;
  if (!aparelho && !clienteId) return null;
  const itens = aparelho ? await itensPorIds(tx, [aparelho], [], verCusto) : [];
  const [c] = clienteId
    ? await tx<{ id: string; nome: string; whatsapp: string | null; origem: string | null }[]>`
        select id, nome, whatsapp, origem from pessoa where id = ${clienteId} and eh_cliente`
    : [];
  return {
    id: '',
    estado: {
      linhas: itens.map((i) => ({ tipo: i.tipo, id: i.id, quantidade: 1, precoTexto: '' })),
      descTipo: 'valor', descTexto: '', cliente: c ?? null, trocas: [], observacao: '',
    },
    itens,
    indisponiveis: aparelho && itens.length === 0 ? 1 : 0,
  };
}
