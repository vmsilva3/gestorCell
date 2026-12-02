// Inventário na transação do comEmpresa.
import { ErroDominio, ROTULO_STATUS, STATUS_EM_ESTOQUE, validarTransicao, type StatusItem } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { nomeAparelho } from '../formato.ts';
import { lojaPrincipal, movimentar } from '../produtos/dados.ts';
import { calcularResumo, normalizarLeitura, type ResultadoLeitura, type ResumoInventario } from './regras.ts';

export interface Quem { empresaId: string; usuarioId: string }

export interface InventarioAberto { id: string; criadoEm: string; quem: string | null }

const EM_ESTOQUE = [...STATUS_EM_ESTOQUE];

export async function inventarioAberto(tx: Transacao): Promise<InventarioAberto | null> {
  const loja = await lojaPrincipal(tx);
  const [i] = await tx<InventarioAberto[]>`
    select i.id, to_char(i.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "criadoEm", u.nome as quem
      from inventario i left join usuario u on u.empresa_id = i.empresa_id and u.id = i.criado_por
     where i.loja_id = ${loja} and i.status = 'aberto'`;
  return i ?? null;
}

export async function abrirInventario(tx: Transacao, q: Quem): Promise<string> {
  const atual = await inventarioAberto(tx);
  if (atual) return atual.id;
  const loja = await lojaPrincipal(tx);
  const [i] = await tx<{ id: string }[]>`insert into inventario (empresa_id, loja_id) values (${q.empresaId}, ${loja}) returning id`;
  if (!i) throw new Error('inventário não foi criado');
  return i.id;
}

async function exigirAberto(tx: Transacao, id: string): Promise<{ lojaId: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErroDominio('INVENTARIO_NAO_ENCONTRADO', 'Inventário não encontrado.');
  const [i] = await tx<{ lojaId: string; status: string }[]>`select loja_id as "lojaId", status from inventario where id = ${id}`;
  if (!i) throw new ErroDominio('INVENTARIO_NAO_ENCONTRADO', 'Inventário não encontrado.');
  if (i.status !== 'aberto') throw new ErroDominio('INVENTARIO_FECHADO', 'Este inventário já foi concluído ou cancelado.');
  return { lojaId: i.lojaId };
}

export async function registrarLeitura(tx: Transacao, inventarioId: string, texto: string, quantidade: number, q: Quem): Promise<ResultadoLeitura> {
  const { lojaId } = await exigirAberto(tx, inventarioId);
  const lido = normalizarLeitura(texto);
  if (!lido) throw new ErroDominio('LEITURA_INVALIDA', 'Código inválido. Bipe de novo ou digite só números e letras.');
  const { codigo } = lido;

  const [aparelho] = await tx<{ id: string; nome: string; capacidadeGb: number | null; cor: string | null; status: StatusItem; lojaId: string }[]>`
    select i.id, m.nome, m.capacidade_gb as "capacidadeGb", m.cor, i.status, i.loja_id as "lojaId"
      from item_serializado i join modelo m on m.id = i.modelo_id
     where ${codigo} in (i.imei1, i.imei2, i.serial)
     order by (i.status = any(${EM_ESTOQUE})) desc, i.criado_em desc limit 1`;
  if (aparelho) {
    const nome = nomeAparelho({ nome: aparelho.nome, capacidade_gb: aparelho.capacidadeGb, cor: aparelho.cor });
    const emEstoque = EM_ESTOQUE.includes(aparelho.status) && aparelho.lojaId === lojaId;
    const [ja] = await tx<{ id: string }[]>`select id from inventario_leitura where inventario_id = ${inventarioId} and item_id = ${aparelho.id}`;
    if (ja) return { tipo: 'aparelho', situacao: 'repetido', nome, status: ROTULO_STATUS[aparelho.status] };
    await tx`insert into inventario_leitura (empresa_id, inventario_id, codigo, item_id)
             values (${q.empresaId}, ${inventarioId}, ${codigo}, ${aparelho.id})`;
    return { tipo: 'aparelho', situacao: emEstoque ? 'conferido' : 'fora_do_estoque', nome, status: ROTULO_STATUS[aparelho.status] };
  }

  const [produto] = await tx<{ id: string; nome: string }[]>`select id, nome from produto where codigo_barras = ${codigo}`;
  if (produto) {
    await tx`insert into inventario_leitura (empresa_id, inventario_id, codigo, produto_id, quantidade)
             values (${q.empresaId}, ${inventarioId}, ${codigo}, ${produto.id}, ${quantidade})`;
    const [c] = await tx<{ n: number }[]>`
      select coalesce(sum(quantidade), 0)::int as n from inventario_leitura where inventario_id = ${inventarioId} and produto_id = ${produto.id}`;
    return { tipo: 'produto', nome: produto.nome, contado: c?.n ?? quantidade };
  }

  await tx`insert into inventario_leitura (empresa_id, inventario_id, codigo) values (${q.empresaId}, ${inventarioId}, ${codigo})`;
  return { tipo: 'nao_encontrado', codigo };
}

export async function desfazerLeitura(tx: Transacao, inventarioId: string, leituraId: number): Promise<void> {
  await exigirAberto(tx, inventarioId);
  await tx`delete from inventario_leitura where id = ${leituraId} and inventario_id = ${inventarioId}`;
}

export interface LeituraRecente { id: number; codigo: string; descricao: string; quantidade: number; quando: string }

export async function leiturasRecentes(tx: Transacao, inventarioId: string): Promise<{ total: number; recentes: LeituraRecente[]; ultimaEm: Date | null }> {
  const recentes = await tx<LeituraRecente[]>`
    select l.id, l.codigo, l.quantidade, to_char(l.criado_em at time zone 'America/Sao_Paulo', 'HH24:MI') as quando,
           coalesce(m.nome || coalesce(' ' || m.capacidade_gb || ' GB', '') || coalesce(' ' || m.cor, ''), p.nome, 'Não encontrado') as descricao
      from inventario_leitura l
      left join item_serializado i on i.empresa_id = l.empresa_id and i.id = l.item_id
      left join modelo m on m.id = i.modelo_id
      left join produto p on p.empresa_id = l.empresa_id and p.id = l.produto_id
     where l.inventario_id = ${inventarioId} order by l.criado_em desc, l.id desc limit 20`;
  const [t] = await tx<{ n: number; ultima: Date | null }[]>`
    select count(*)::int as n, max(criado_em) as ultima from inventario_leitura where inventario_id = ${inventarioId}`;
  return { total: t?.n ?? 0, recentes: [...recentes], ultimaEm: t?.ultima ?? null };
}

export async function resumoInventario(tx: Transacao, inventarioId: string): Promise<ResumoInventario> {
  const [inv] = await tx<{ lojaId: string }[]>`select loja_id as "lojaId" from inventario where id = ${inventarioId}`;
  if (!inv) throw new ErroDominio('INVENTARIO_NAO_ENCONTRADO', 'Inventário não encontrado.');
  const emEstoque = await tx<{ id: string; nome: string; capacidadeGb: number | null; cor: string | null; codigo: string | null; status: StatusItem }[]>`
    select i.id, m.nome, m.capacidade_gb as "capacidadeGb", m.cor, coalesce(i.imei1, i.serial) as codigo, i.status
      from item_serializado i join modelo m on m.id = i.modelo_id
     where i.loja_id = ${inv.lojaId} and i.status = any(${EM_ESTOQUE}) order by m.nome`;
  const lidos = await tx<{ id: string; nome: string; capacidadeGb: number | null; cor: string | null; status: StatusItem; lojaId: string }[]>`
    select i.id, m.nome, m.capacidade_gb as "capacidadeGb", m.cor, i.status, i.loja_id as "lojaId"
      from inventario_leitura l join item_serializado i on i.empresa_id = l.empresa_id and i.id = l.item_id
      join modelo m on m.id = i.modelo_id where l.inventario_id = ${inventarioId}`;
  const naoEncontrados = await tx<{ codigo: string }[]>`
    select codigo from inventario_leitura where inventario_id = ${inventarioId} and item_id is null and produto_id is null order by id`;
  const contados = await tx<{ id: string; nome: string; saldo: number; contado: number }[]>`
    select p.id, p.nome, coalesce((select quantidade from produto_saldo s where s.produto_id = p.id and s.loja_id = ${inv.lojaId}), 0) as saldo,
           sum(l.quantidade)::int as contado
      from inventario_leitura l join produto p on p.empresa_id = l.empresa_id and p.id = l.produto_id
     where l.inventario_id = ${inventarioId} group by p.id order by p.nome`;
  const comSaldo = await tx<{ id: string; nome: string; saldo: number }[]>`
    select p.id, p.nome, s.quantidade as saldo from produto_saldo s join produto p on p.empresa_id = s.empresa_id and p.id = s.produto_id
     where s.loja_id = ${inv.lojaId} and s.quantidade > 0 and p.ativo order by p.nome`;
  const n = (a: { nome: string; capacidadeGb: number | null; cor: string | null }) => nomeAparelho({ nome: a.nome, capacidade_gb: a.capacidadeGb, cor: a.cor });
  return calcularResumo({
    // em conserto e não bipado: está fora da loja, não falta (decisão do dono, dez/2026)
    emEstoque: emEstoque.map((a) => ({ id: a.id, nome: n(a), codigo: a.codigo, status: ROTULO_STATUS[a.status], foraDaLoja: a.status === 'em_conserto' })),
    lidosAparelhos: lidos.map((a) => ({ id: a.id, nome: n(a), status: ROTULO_STATUS[a.status], emEstoque: EM_ESTOQUE.includes(a.status) && a.lojaId === inv.lojaId })),
    naoEncontrados: naoEncontrados.map((x) => x.codigo),
    produtosContados: [...contados],
    produtosComSaldo: [...comSaldo],
  });
}

export interface OpcoesConclusao {
  /** Ajusta o saldo dos produtos bipados para o que foi contado. */
  ajustarProdutos: boolean;
  /** Zera produtos com saldo que não foram bipados. */
  zerarNaoContados: boolean;
  /** Dá baixa (Balanço) nos aparelhos em estoque que não foram bipados. */
  baixarFaltantes: boolean;
}

export async function concluirInventario(tx: Transacao, inventarioId: string, o: OpcoesConclusao, q: Quem): Promise<ResumoInventario> {
  await exigirAberto(tx, inventarioId);
  const r = await resumoInventario(tx, inventarioId);
  const motivo = `Inventário de ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`;
  if (o.ajustarProdutos) {
    for (const p of r.produtos) if (p.diferenca !== 0) await movimentar(tx, p.id, { tipo: 'ajuste', quantidade: p.contado, custoUnitario: null, motivo }, q);
  }
  if (o.zerarNaoContados) {
    for (const p of r.produtosNaoContados) await movimentar(tx, p.id, { tipo: 'ajuste', quantidade: 0, custoUnitario: null, motivo }, q);
  }
  if (o.baixarFaltantes) {
    for (const a of r.aparelhosFaltando) {
      const [it] = await tx<{ status: StatusItem }[]>`select status from item_serializado where id = ${a.id} for update`;
      if (!it) continue;
      validarTransicao(it.status, 'baixado', `Balanço: ${motivo}`);
      await tx`update item_serializado set status = 'baixado', motivo_baixa = ${`Balanço: ${motivo}`} where id = ${a.id}`;
    }
  }
  const resumo = { ...r, opcoes: o };
  await tx`update inventario set status = 'concluido', concluido_em = now(), concluido_por = ${q.usuarioId},
             resumo = ${tx.json(resumo as never)} where id = ${inventarioId}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'concluir', 'inventario', ${inventarioId},
                   ${tx.json({ faltando: r.aparelhosFaltando.length, produtos: r.produtos.length, opcoes: o } as never)})`;
  return r;
}

export async function cancelarInventario(tx: Transacao, inventarioId: string, q: Quem): Promise<void> {
  await exigirAberto(tx, inventarioId);
  await tx`update inventario set status = 'cancelado', concluido_em = now(), concluido_por = ${q.usuarioId} where id = ${inventarioId}`;
}

export async function historicoInventarios(tx: Transacao) {
  return [...await tx<{ id: string; status: string; quando: string; quem: string | null; faltando: number | null; produtos: number | null }[]>`
    select i.id, i.status, to_char(i.concluido_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando, u.nome as quem,
           jsonb_array_length(i.resumo -> 'aparelhosFaltando') as faltando, jsonb_array_length(i.resumo -> 'produtos') as produtos
      from inventario i left join usuario u on u.empresa_id = i.empresa_id and u.id = i.concluido_por
     where i.status <> 'aberto' order by i.concluido_em desc limit 20`];
}
