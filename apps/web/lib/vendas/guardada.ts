// Venda feita sem internet e enviada depois, na transação do comEmpresa.
// A chave vem do aparelho: a mesma chave grava uma vez só (venda_envio).
import { conferirVendaGuardada, ErroDominio, hojeNoFuso } from '@gestorcell/core';
import { caixaAbertoId } from '../caixa/dados.ts';
import type { Transacao } from '../db/acesso.ts';
import { finalizarVenda, type VendaRegistrada } from './dados.ts';
import type { Carrinho, Permissoes } from './regras.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface EnvioGuardada {
  /** Gerada no aparelho quando a venda foi guardada. */
  chave: string;
  /** Hora em que a venda foi feita sem internet; null quando ela é finalizada agora no Vender (pendência resolvida). */
  vendidaEm: Date | null;
  /** Caixa aberto quando a venda foi feita; null para usar o caixa aberto agora. */
  caixaId: string | null;
}

export interface VendaEnviada extends VendaRegistrada {
  /** A chave já tinha sido gravada: nada foi gravado de novo. */
  repetida: boolean;
}

export async function enviarVendaGuardada(tx: Transacao, carrinho: Carrinho, pode: Permissoes, e: EnvioGuardada, agora: Date = new Date()): Promise<VendaEnviada> {
  if (!UUID.test(e.chave)) throw new ErroDominio('VENDA_GUARDADA_CHAVE', 'A venda guardada não foi reconhecida. Abra no Vender e finalize de novo.');
  // duas tentativas ao mesmo tempo com a mesma chave: a segunda espera a primeira e acha a venda
  await tx`select pg_advisory_xact_lock(hashtextextended(${`venda_envio:${e.chave.toLowerCase()}`}, 0))`;
  const [ja] = await tx<{ vendaId: string; numero: number }[]>`
    select g.venda_id as "vendaId", v.numero::int as numero
      from venda_envio g join venda v on v.empresa_id = g.empresa_id and v.id = g.venda_id
     where g.chave = ${e.chave}`;
  if (ja) return { ...ja, repetida: true };
  if (e.vendidaEm) conferirVendaGuardada(e.vendidaEm, agora);
  if (e.caixaId !== null) {
    const aberto = await caixaAbertoId(tx);
    if (!aberto || aberto !== e.caixaId) {
      throw new ErroDominio('CAIXA_DA_VENDA_FECHADO', 'O caixa em que a venda foi feita já foi fechado. Abra a venda no Vender para lançar no caixa aberto agora.');
    }
  }
  const hoje = hojeNoFuso(e.vendidaEm ?? agora);
  const r = await finalizarVenda(tx, carrinho, pode, null, null, hoje);
  await tx`
    insert into venda_envio (empresa_id, chave, venda_id, vendida_em)
    values (empresa_atual(), ${e.chave}, ${r.vendaId}, coalesce(${e.vendidaEm}::timestamptz, now()))`;
  return { ...r, repetida: false };
}

/** Hora em que a venda foi feita sem internet (para o detalhe da venda). */
export async function vendidaSemInternet(tx: Transacao, vendaId: string): Promise<string | null> {
  if (!UUID.test(vendaId)) return null;
  const [g] = await tx<{ quando: string }[]>`
    select to_char(g.vendida_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando
      from venda_envio g join venda v on v.empresa_id = g.empresa_id and v.id = g.venda_id
     where g.venda_id = ${vendaId} and g.vendida_em < v.criado_em - interval '1 minute'`;
  return g?.quando ?? null;
}
