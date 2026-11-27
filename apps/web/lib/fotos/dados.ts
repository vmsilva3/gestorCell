// Fotos do aparelho, na transação do comEmpresa. O arquivo vai para o
// armazém (Supabase Storage em produção; um falso nos testes).
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import { caminhoFoto, conferirFoto, LIMITE_FOTOS, MENSAGEM_FOTO, type TipoFoto } from './regras.ts';

export interface Armazem {
  enviar(caminho: string, bytes: Uint8Array, tipo: TipoFoto): Promise<void>;
  apagar(caminhos: string[]): Promise<void>;
  /** Links assinados por caminho; o que falhar fica de fora. */
  links(caminhos: string[], segundos: number): Promise<Map<string, string>>;
}

export interface Quem { empresaId: string; usuarioId: string }

export interface Foto { id: string; url: string | null; quando: string; quem: string | null }

const UUID = /^[0-9a-f-]{36}$/i;

async function auditar(tx: Transacao, q: Quem, acao: string, itemId: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${acao}, 'item_serializado', ${itemId}, ${tx.json(dados as never)})`;
}

/**
 * Registra e envia. O registro entra antes do envio na mesma transação: se
 * o envio falhar, o registro é desfeito junto.
 */
export async function enviarFoto(tx: Transacao, armazem: Armazem, itemId: string, bytes: Uint8Array, q: Quem): Promise<string> {
  const r = conferirFoto(bytes);
  if ('problema' in r) throw new ErroDominio(`FOTO_${r.problema}`, MENSAGEM_FOTO[r.problema]);
  const [item] = await tx<{ id: string }[]>`
    select id from item_serializado where id = ${UUID.test(itemId) ? itemId : null} for update`;
  if (!item) throw new ErroDominio('APARELHO_NAO_ENCONTRADO', 'Aparelho não encontrado.');
  const [{ n } = { n: 0 }] = await tx<{ n: number }[]>`select count(*)::int as n from aparelho_foto where item_id = ${itemId}`;
  if (n >= LIMITE_FOTOS) throw new ErroDominio('FOTO_LIMITE', MENSAGEM_FOTO.LIMITE);
  const fotoId = randomUUID();
  const caminho = caminhoFoto(q.empresaId, itemId, fotoId, r.tipo);
  await tx`insert into aparelho_foto (empresa_id, item_id, caminho, tipo, tamanho)
           values (${q.empresaId}, ${itemId}, ${caminho}, ${r.tipo}, ${bytes.length})`;
  await auditar(tx, q, 'foto_incluir', itemId, { caminho });
  await armazem.enviar(caminho, bytes, r.tipo);
  return caminho;
}

/** Tira da ficha e devolve o caminho para apagar do armazém depois do commit. */
export async function removerFoto(tx: Transacao, itemId: string, fotoId: string, q: Quem): Promise<string> {
  const [f] = await tx<{ caminho: string }[]>`
    delete from aparelho_foto where id = ${UUID.test(fotoId) ? fotoId : null} and item_id = ${UUID.test(itemId) ? itemId : null}
    returning caminho`;
  if (!f) throw new ErroDominio('FOTO_NAO_ENCONTRADA', 'Esta foto já foi removida.');
  await auditar(tx, q, 'foto_remover', itemId, { caminho: f.caminho });
  return f.caminho;
}

export interface FotoGuardada { id: string; caminho: string; quando: string; quem: string | null }

/** Fotos registradas do aparelho (só o banco; os links vêm de assinarFotos, fora da transação). */
export async function listarFotos(tx: Transacao, itemId: string): Promise<FotoGuardada[]> {
  if (!UUID.test(itemId)) return [];
  const linhas = await tx<FotoGuardada[]>`
    select f.id, f.caminho, to_char(f.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando, u.nome as quem
      from aparelho_foto f left join usuario u on u.empresa_id = f.empresa_id and u.id = f.criado_por
     where f.item_id = ${itemId} order by f.criado_em, f.id`;
  return [...linhas];
}

/** Links assinados de 1 hora. Sem armazém (ou se ele falhar), a foto aparece sem imagem em vez de derrubar a ficha. */
export async function assinarFotos(armazem: Armazem, fotos: FotoGuardada[]): Promise<Foto[]> {
  let links = new Map<string, string>();
  try {
    links = await armazem.links(fotos.map((f) => f.caminho), 3600);
  } catch (e) {
    console.error('links das fotos:', e instanceof Error ? e.message : e);
  }
  return fotos.map((f) => ({ id: f.id, url: links.get(f.caminho) ?? null, quando: f.quando, quem: f.quem }));
}
