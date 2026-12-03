// Produtos por quantidade, na transação do comEmpresa. Saldo e custo médio
// mudam só por movimento (gatilho da migração 0011).
import { ErroDominio, type CategoriaProduto, type TipoMovimentoProduto } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { escaparLike } from '../estoque/filtros.ts';
import type { DadosProduto } from './regras.ts';

export interface Quem { empresaId: string; usuarioId: string }

export interface ProdutoNaLista {
  id: string;
  nome: string;
  categoria: CategoriaProduto;
  grupo: string | null;
  codigoBarras: string | null;
  preco: number | null;
  /** Só com permissão de ver custo. */
  custoMedio: number | null;
  estoqueMinimo: number;
  saldo: number;
  ativo: boolean;
  exemplo: boolean;
}

export interface FiltrosProduto {
  categoria: CategoriaProduto | 'todas';
  busca: string;
  soAbaixoDoMinimo: boolean;
  inativos: boolean;
}

export async function lojaPrincipal(tx: Transacao): Promise<string> {
  const [l] = await tx<{ id: string }[]>`select id from loja where ativa order by criado_em limit 1`;
  if (!l) throw new Error('empresa sem loja ativa');
  return l.id;
}

export async function listarProdutos(tx: Transacao, f: FiltrosProduto, verCusto: boolean): Promise<ProdutoNaLista[]> {
  const busca = f.busca.trim().slice(0, 80);
  const padrao = `%${escaparLike(busca)}%`;
  const codigo = busca.replace(/\s/g, '').toUpperCase();
  const linhas = await tx<(Omit<ProdutoNaLista, 'custoMedio'> & { custoMedio: number })[]>`
    select p.id, p.nome, p.categoria, p.grupo, p.codigo_barras as "codigoBarras", p.preco, p.custo_medio as "custoMedio",
           p.estoque_minimo as "estoqueMinimo", coalesce(sum(s.quantidade), 0)::int as saldo, p.ativo, p.exemplo
      from produto p left join produto_saldo s on s.empresa_id = p.empresa_id and s.produto_id = p.id
     where (${f.inativos} or p.ativo)
       and (${f.categoria} = 'todas' or p.categoria = ${f.categoria})
       and (${busca} = '' or p.nome ilike ${padrao} or p.grupo ilike ${padrao} or p.codigo_barras = ${codigo})
     group by p.id
    having (not ${f.soAbaixoDoMinimo}) or coalesce(sum(s.quantidade), 0) < greatest(p.estoque_minimo, 1)
     order by p.ativo desc, lower(p.nome)
     limit 300`;
  return linhas.map((l) => ({ ...l, custoMedio: verCusto ? l.custoMedio : null }));
}

export interface MovimentoProduto {
  quando: string;
  tipo: TipoMovimentoProduto;
  quantidade: number;
  custoUnitario: number | null;
  motivo: string | null;
  quem: string | null;
}

export async function lerProduto(tx: Transacao, id: string, verCusto: boolean): Promise<(ProdutoNaLista & { movimentos: MovimentoProduto[] }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [p] = await tx<(Omit<ProdutoNaLista, 'custoMedio'> & { custoMedio: number })[]>`
    select p.id, p.nome, p.categoria, p.grupo, p.codigo_barras as "codigoBarras", p.preco, p.custo_medio as "custoMedio",
           p.estoque_minimo as "estoqueMinimo", p.ativo, p.exemplo,
           (select coalesce(sum(quantidade), 0)::int from produto_saldo s where s.produto_id = p.id) as saldo
      from produto p where p.id = ${id}`;
  if (!p) return null;
  const movimentos = await tx<MovimentoProduto[]>`
    select to_char(m.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') as quando, m.tipo, m.quantidade,
           m.custo_unitario as "custoUnitario", m.motivo, u.nome as quem
      from produto_movimento m left join usuario u on u.empresa_id = m.empresa_id and u.id = m.usuario_id
     where m.produto_id = ${id} order by m.criado_em desc, m.id desc limit 100`;
  return {
    ...p,
    custoMedio: verCusto ? p.custoMedio : null,
    movimentos: movimentos.map((m) => ({ ...m, custoUnitario: verCusto ? m.custoUnitario : null })),
  };
}

async function auditar(tx: Transacao, q: Quem, acao: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${acao}, 'produto', ${id}, ${tx.json(dados as never)})`;
}

async function codigoLivre(tx: Transacao, codigo: string | null, exceto: string | null) {
  if (!codigo) return;
  const [outro] = await tx<{ nome: string }[]>`
    select nome from produto where codigo_barras = ${codigo} and (${exceto}::uuid is null or id <> ${exceto}::uuid)`;
  if (outro) throw new ErroDominio('CODIGO_EM_USO', `Este código já é do produto "${outro.nome}".`);
}

/** Cadastra; com quantidade inicial, já faz a primeira entrada (custo obrigatório). */
export async function criarProduto(
  tx: Transacao, d: DadosProduto, inicial: { quantidade: number; custo: number } | null, q: Quem,
): Promise<string> {
  await codigoLivre(tx, d.codigoBarras, null);
  const [p] = await tx<{ id: string }[]>`
    insert into produto (empresa_id, nome, categoria, grupo, codigo_barras, preco, estoque_minimo)
    values (${q.empresaId}, ${d.nome}, ${d.categoria}, ${d.grupo ?? null}, ${d.codigoBarras}, ${d.preco}, ${d.estoqueMinimo}) returning id`;
  if (!p) throw new Error('produto não foi gravado');
  await auditar(tx, q, 'criar', p.id, { nome: d.nome });
  if (inicial) await movimentar(tx, p.id, { tipo: 'entrada', quantidade: inicial.quantidade, custoUnitario: inicial.custo, motivo: null }, q);
  return p.id;
}

export async function editarProduto(tx: Transacao, id: string, d: DadosProduto & { ativo: boolean }, q: Quem): Promise<void> {
  const [antes] = await tx<{ nome: string }[]>`select nome from produto where id = ${id} for update`;
  if (!antes) throw new ErroDominio('PRODUTO_NAO_ENCONTRADO', 'Produto não encontrado.');
  await codigoLivre(tx, d.codigoBarras, id);
  await tx`update produto set nome = ${d.nome}, categoria = ${d.categoria}, grupo = ${d.grupo ?? null}, codigo_barras = ${d.codigoBarras},
             preco = ${d.preco}, estoque_minimo = ${d.estoqueMinimo}, ativo = ${d.ativo} where id = ${id}`;
  await auditar(tx, q, 'editar', id, { antes: antes.nome, depois: d });
}

export interface NovoMovimento {
  tipo: 'entrada' | 'ajuste' | 'baixa';
  /** Entrada: positiva. Baixa: positiva (o sistema tira). Ajuste: a contagem nova. */
  quantidade: number;
  custoUnitario: number | null;
  motivo: string | null;
}

/** Registra o movimento; o gatilho atualiza saldo e custo médio. Devolve a diferença aplicada. */
export async function movimentar(tx: Transacao, id: string, m: NovoMovimento, q: Quem): Promise<number> {
  const [p] = await tx<{ ativo: boolean }[]>`select ativo from produto where id = ${/^[0-9a-f-]{36}$/i.test(id) ? id : null} for update`;
  if (!p) throw new ErroDominio('PRODUTO_NAO_ENCONTRADO', 'Produto não encontrado.');
  const loja = await lojaPrincipal(tx);
  let delta: number;
  if (m.tipo === 'entrada') {
    if (m.custoUnitario === null) throw new ErroDominio('CUSTO_OBRIGATORIO', 'Informe o custo de cada unidade.');
    delta = m.quantidade;
  } else if (m.tipo === 'baixa') {
    delta = -m.quantidade;
  } else {
    const [s] = await tx<{ q: number }[]>`
      select coalesce(sum(quantidade), 0)::int as q from produto_saldo where produto_id = ${id} and loja_id = ${loja}`;
    delta = m.quantidade - (s?.q ?? 0);
    if (delta === 0) return 0;
  }
  await tx`insert into produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario, motivo)
           values (${q.empresaId}, ${loja}, ${id}, ${m.tipo}, ${delta}, ${m.tipo === 'entrada' ? m.custoUnitario : null},
                   ${m.motivo})`;
  return delta;
}

/** Sugestões de categoria: a lista de Configurações e as que a loja já usou em algum produto. */
export async function categoriasDaLoja(tx: Transacao): Promise<string[]> {
  const linhas = await tx<{ nome: string }[]>`
    select nome from (
      select nome, 0 as fonte, ordem from lista_opcao where tipo = 'categoria_produto' and ativo
      union all
      select distinct grupo, 1, 0 from produto where grupo is not null
    ) c order by fonte, ordem, lower(nome)`;
  const vistos = new Set<string>();
  return linhas.map((l) => l.nome).filter((n) => (vistos.has(n.toLowerCase()) ? false : (vistos.add(n.toLowerCase()), true)));
}
