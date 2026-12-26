// Caixa da loja, na transação do comEmpresa. O esperado vem sempre dos
// movimentos gravados (core: esperadoDoCaixa), nunca do que a tela mandou.
import {
  caixaEsquecido, conferirFechamento, conferirSangria, ErroDominio, esperadoDoCaixa, foraDoSaldo,
  type Centavos, type Conferencia, type FormaPagamento, type PorForma, type TipoMovimentoCaixa, type ValorForaDoSaldo,
} from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { lojaPrincipal } from '../produtos/dados.ts';

export interface Quem { empresaId: string; usuarioId: string }

export interface MovimentoNaTela {
  id: number;
  tipo: TipoMovimentoCaixa;
  forma: FormaPagamento;
  valor: Centavos;
  descricao: string | null;
  quando: string;
  quem: string | null;
}

export interface CaixaNaTela {
  id: string;
  status: 'aberto' | 'fechado';
  abertoEm: string;
  abertoPor: string | null;
  fechadoEm: string | null;
  fechadoPor: string | null;
  movimentos: MovimentoNaTela[];
  esperado: PorForma;
  /** Só de caixa fechado. */
  conferencia: { contado: PorForma; diferenca: Centavos; motivo: string | null } | null;
}

const UUID = /^[0-9a-f-]{36}$/i;

async function auditar(tx: Transacao, q: Quem, acao: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${acao}, 'caixa', ${id}, ${tx.json(dados as never)})`;
}

/** Id do caixa aberto da loja principal, ou null. */
export async function caixaAbertoId(tx: Transacao): Promise<string | null> {
  const loja = await lojaPrincipal(tx);
  const [c] = await tx<{ id: string }[]>`select id from caixa where loja_id = ${loja} and status = 'aberto'`;
  return c?.id ?? null;
}

export interface AvisoCaixa {
  /** "09:02", ou "30/11 09:02" quando não abriu hoje; null com o caixa fechado. */
  desde: string | null;
  /** Primeiro nome de quem abriu. */
  quem: string | null;
  /** Aberto há mais de 24 horas: a tela pede para fechar. */
  esquecido: boolean;
}

/** Aviso do menu: aberto desde quando e por quem, ou fechado. */
export async function avisoDoCaixa(tx: Transacao, agora: Date = new Date()): Promise<AvisoCaixa> {
  const loja = await lojaPrincipal(tx);
  const [c] = await tx<{ desde: string; quem: string | null; abertoEm: Date }[]>`
    select to_char(c.aberto_em at time zone 'America/Sao_Paulo',
                   case when (c.aberto_em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date then 'HH24:MI' else 'DD/MM HH24:MI' end) as desde,
           split_part(btrim(u.nome), ' ', 1) as quem, c.aberto_em as "abertoEm"
      from caixa c left join usuario u on u.empresa_id = c.empresa_id and u.id = c.aberto_por
     where c.loja_id = ${loja} and c.status = 'aberto'`;
  return c ? { desde: c.desde, quem: c.quem, esquecido: caixaEsquecido(new Date(c.abertoEm), agora) } : { desde: null, quem: null, esquecido: false };
}

export async function abrirCaixa(tx: Transacao, troco: Centavos, q: Quem): Promise<string> {
  if (!Number.isSafeInteger(troco) || troco < 0) throw new ErroDominio('VALOR_INVALIDO', 'Informe o troco da gaveta (pode ser zero).');
  if (await caixaAbertoId(tx)) throw new ErroDominio('CAIXA_JA_ABERTO', 'O caixa já está aberto.');
  const loja = await lojaPrincipal(tx);
  const [c] = await tx<{ id: string }[]>`insert into caixa (empresa_id, loja_id) values (${q.empresaId}, ${loja}) returning id`;
  if (!c) throw new Error('caixa não foi gravado');
  if (troco > 0) {
    await tx`insert into caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao)
             values (${q.empresaId}, ${c.id}, 'abertura', 'dinheiro', ${troco}, 'Troco da gaveta')`;
  }
  await auditar(tx, q, 'abrir', c.id, { troco });
  return c.id;
}

async function movimentosDe(tx: Transacao, caixaId: string): Promise<MovimentoNaTela[]> {
  const linhas = await tx<MovimentoNaTela[]>`
    select m.id::int as id, m.tipo, m.forma, m.valor, m.descricao,
           to_char(m.criado_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') as quando, u.nome as quem
      from caixa_movimento m left join usuario u on u.empresa_id = m.empresa_id and u.id = m.usuario_id
     where m.caixa_id = ${caixaId} order by m.criado_em, m.id`;
  return [...linhas];
}

/** O que está no caixa aberto e só entra no saldo das contas ao fechar; null com o caixa fechado. */
export async function foraDoSaldoNoCaixa(tx: Transacao): Promise<ValorForaDoSaldo | null> {
  const id = await caixaAbertoId(tx);
  return id ? foraDoSaldo(await movimentosDe(tx, id)) : null;
}

/** Suprimento (põe dinheiro) ou sangria (tira, com motivo e sem passar do que há na gaveta). */
export async function movimentarCaixa(
  tx: Transacao, tipo: 'suprimento' | 'sangria', valor: Centavos, descricao: string, q: Quem,
): Promise<void> {
  const caixaId = await caixaAbertoId(tx);
  if (!caixaId) throw new ErroDominio('CAIXA_FECHADO', 'Abra o caixa antes.');
  // trava o caixa: duas sangrias ao mesmo tempo não passam do dinheiro da gaveta
  const [aberto] = await tx`select 1 from caixa where id = ${caixaId} and status = 'aberto' for update`;
  if (!aberto) throw new ErroDominio('CAIXA_FECHADO', 'Este caixa já foi fechado.');
  const texto = descricao.replace(/\s+/g, ' ').trim().slice(0, 200);
  if (tipo === 'sangria') {
    if (!texto) throw new ErroDominio('MOTIVO_OBRIGATORIO', 'Diga o motivo da sangria (ex.: depósito no banco).');
    conferirSangria(valor, esperadoDoCaixa(await movimentosDe(tx, caixaId)).dinheiro);
  } else if (!Number.isSafeInteger(valor) || valor <= 0) {
    throw new ErroDominio('VALOR_INVALIDO', 'Informe um valor maior que zero.');
  }
  await tx`insert into caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao)
           values (${q.empresaId}, ${caixaId}, ${tipo}, 'dinheiro', ${valor}, ${texto || null})`;
}

export async function lerCaixa(tx: Transacao, id: string): Promise<CaixaNaTela | null> {
  if (!UUID.test(id)) return null;
  const [c] = await tx<{
    id: string; status: 'aberto' | 'fechado'; abertoEm: string; abertoPor: string | null; fechadoEm: string | null; fechadoPor: string | null;
    contado: PorForma | null; diferenca: number | null; motivo: string | null;
  }[]>`
    select c.id, c.status,
           to_char(c.aberto_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "abertoEm", ua.nome as "abertoPor",
           to_char(c.fechado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "fechadoEm", uf.nome as "fechadoPor",
           c.contado, c.diferenca, c.motivo_diferenca as motivo
      from caixa c
      left join usuario ua on ua.empresa_id = c.empresa_id and ua.id = c.aberto_por
      left join usuario uf on uf.empresa_id = c.empresa_id and uf.id = c.fechado_por
     where c.id = ${id}`;
  if (!c) return null;
  const movimentos = await movimentosDe(tx, id);
  return {
    id: c.id, status: c.status, abertoEm: c.abertoEm, abertoPor: c.abertoPor, fechadoEm: c.fechadoEm, fechadoPor: c.fechadoPor,
    movimentos,
    esperado: esperadoDoCaixa(movimentos),
    conferencia: c.status === 'fechado' && c.contado ? { contado: c.contado, diferenca: Number(c.diferenca ?? 0), motivo: c.motivo } : null,
  };
}

/** Fecha com o contado da pessoa. O esperado é recalculado aqui, com o caixa travado. */
export async function fecharCaixa(
  tx: Transacao, id: string, contado: Partial<PorForma>, motivo: string, q: Quem,
): Promise<Conferencia> {
  if (!UUID.test(id)) throw new ErroDominio('CAIXA_NAO_ENCONTRADO', 'Caixa não encontrado.');
  const [c] = await tx<{ status: string }[]>`select status from caixa where id = ${id} for update`;
  if (!c) throw new ErroDominio('CAIXA_NAO_ENCONTRADO', 'Caixa não encontrado.');
  if (c.status !== 'aberto') throw new ErroDominio('CAIXA_FECHADO', 'Este caixa já foi fechado.');
  const conf = conferirFechamento(esperadoDoCaixa(await movimentosDe(tx, id)), contado);
  const texto = motivo.replace(/\s+/g, ' ').trim().slice(0, 500);
  if (conf.precisaMotivo && !texto) {
    throw new ErroDominio('MOTIVO_OBRIGATORIO', 'O contado não bate com o esperado. Explique a diferença para fechar.');
  }
  await tx`update caixa set status = 'fechado', fechado_por = ${q.usuarioId}, fechado_em = now(),
             esperado = ${tx.json(conf.esperado)}, contado = ${tx.json(conf.contado)}, diferenca = ${conf.total},
             motivo_diferenca = ${conf.precisaMotivo ? texto : null}
           where id = ${id}`;
  await auditar(tx, q, 'fechar', id, { diferenca: conf.total });
  return conf;
}

export interface CaixaNoHistorico { id: string; abertoEm: string; fechadoEm: string | null; quem: string | null; diferenca: number | null }

export async function historicoCaixas(tx: Transacao): Promise<CaixaNoHistorico[]> {
  const linhas = await tx<CaixaNoHistorico[]>`
    select c.id, to_char(c.aberto_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "abertoEm",
           to_char(c.fechado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as "fechadoEm",
           uf.nome as quem, c.diferenca::int as diferenca
      from caixa c left join usuario uf on uf.empresa_id = c.empresa_id and uf.id = c.fechado_por
     where c.status = 'fechado' order by c.fechado_em desc limit 30`;
  return [...linhas];
}
