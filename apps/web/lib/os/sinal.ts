// Pix da loja e sinal da OS, na transação do comEmpresa.
import { ErroDominio, type Centavos } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

const UUID = /^[0-9a-f-]{36}$/i;

export interface ConfigPix { chave: string | null; nome: string | null; cidade: string | null; sinalBps: number }

export async function configPix(tx: Transacao): Promise<ConfigPix> {
  const [c] = await tx<ConfigPix[]>`select pix_chave as chave, pix_nome as nome, pix_cidade as cidade, sinal_bps as "sinalBps" from empresa`;
  return c ?? { chave: null, nome: null, cidade: null, sinalBps: 0 };
}

export async function salvarConfigPix(tx: Transacao, c: ConfigPix, q: { empresaId: string; usuarioId: string }): Promise<void> {
  await tx`update empresa set pix_chave = ${c.chave}, pix_nome = ${c.nome}, pix_cidade = ${c.cidade}, sinal_bps = ${c.sinalBps}`;
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, 'config_pix', 'empresa', ${q.empresaId}, ${tx.json({ chave: c.chave !== null, sinalBps: c.sinalBps })})`;
}

export interface SinalDaOs { valor: Centavos; forma: 'dinheiro' | 'pix'; quando: string }

export async function sinalDaOs(tx: Transacao, osId: string): Promise<SinalDaOs | null> {
  if (!UUID.test(osId)) return null;
  const [s] = await tx<{ valor: number | null; forma: 'dinheiro' | 'pix' | null; quando: string | null }[]>`
    select sinal_valor::int as valor, sinal_forma as forma, to_char(sinal_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando
      from os where id = ${osId}`;
  return s && s.valor && s.forma && s.quando ? { valor: s.valor, forma: s.forma, quando: s.quando } : null;
}

export async function registrarSinal(tx: Transacao, osId: string, valor: Centavos, forma: 'dinheiro' | 'pix'): Promise<void> {
  if (!UUID.test(osId)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  await tx`select registrar_sinal_os(${osId}, ${valor}, ${forma})`;
}

export async function devolverSinal(tx: Transacao, osId: string, motivo: string): Promise<void> {
  if (!UUID.test(osId)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  await tx`select devolver_sinal_os(${osId}, ${motivo})`;
}
