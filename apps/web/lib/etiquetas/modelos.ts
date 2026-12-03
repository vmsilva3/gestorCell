// Modelos de etiqueta e logo da loja, na transação do comEmpresa.
import { randomUUID } from 'node:crypto';
import { ErroDominio, validarModeloEtiqueta, type CampoEtiqueta, type ModeloEtiqueta, type TabelaTaxas, type TamanhoEtiqueta, type UsoEtiqueta } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';
import type { Armazem } from '../fotos/dados.ts';
import { conferirFoto, type ProblemaFoto, type TipoFoto } from '../fotos/regras.ts';

export const MENSAGEM_LOGO: Readonly<Record<ProblemaFoto, string>> = {
  VAZIA: 'Escolha a imagem da logo.',
  GRANDE: 'A logo passou de 4 MB. Envie uma imagem menor.',
  FORMATO: 'Use a logo em JPG, PNG ou WebP.',
};

export interface Quem { empresaId: string; usuarioId: string }
export interface ModeloSalvo extends ModeloEtiqueta { id: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXTENSAO: Readonly<Record<TipoFoto, string>> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

async function auditar(tx: Transacao, q: Quem, acao: string, entidade: string, id: string, dados: Record<string, unknown>) {
  await tx`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, dados)
           values (${q.empresaId}, ${q.usuarioId}, ${acao}, ${entidade}, ${id}, ${tx.json(dados as never)})`;
}

export async function listarModelos(tx: Transacao): Promise<ModeloSalvo[]> {
  const linhas = await tx<{ id: string; nome: string; uso: UsoEtiqueta; tamanho: TamanhoEtiqueta; campos: CampoEtiqueta[]; parcelas: number; copias: number; padrao: boolean }[]>`
    select id, nome, uso, tamanho, campos, parcelas, copias, padrao from modelo_etiqueta order by uso, ordem, criado_em, lower(nome)`;
  return [...linhas];
}

/** O modelo pedido, se for do uso certo; senão o padrão do uso; senão o primeiro. */
export function escolherModelo(modelos: readonly ModeloSalvo[], uso: UsoEtiqueta, id: string | null): ModeloSalvo | null {
  const doUso = modelos.filter((m) => m.uso === uso);
  return doUso.find((m) => m.id === id) ?? doUso.find((m) => m.padrao) ?? doUso[0] ?? null;
}

/** Cria (id null) ou altera um modelo. O uso não muda depois de criado. */
export async function salvarModelo(tx: Transacao, id: string | null, d: Parameters<typeof validarModeloEtiqueta>[0], q: Quem): Promise<string> {
  const m = validarModeloEtiqueta(d);
  const [repetido] = await tx<{ id: string }[]>`select id from modelo_etiqueta where lower(nome) = lower(${m.nome}) and id is distinct from ${id}`;
  if (repetido) throw new ErroDominio('MODELO_REPETIDO', `Já existe um modelo chamado "${m.nome}". Use outro nome.`);
  if (id === null) {
    const [{ n } = { n: 0 }] = await tx<{ n: number }[]>`select count(*)::int as n from modelo_etiqueta`;
    if (n >= 20) throw new ErroDominio('MODELOS_DEMAIS', 'Até 20 modelos de etiqueta. Altere um que não usa mais.');
    const [{ temPadrao } = { temPadrao: false }] = await tx<{ temPadrao: boolean }[]>`select exists (select 1 from modelo_etiqueta where uso = ${m.uso} and padrao) as "temPadrao"`;
    const [novo] = await tx<{ id: string }[]>`
      insert into modelo_etiqueta (empresa_id, nome, uso, tamanho, campos, parcelas, copias, padrao, ordem)
      values (${q.empresaId}, ${m.nome}, ${m.uso}, ${m.tamanho}, ${m.campos}, ${m.parcelas}, ${m.copias}, ${!temPadrao}, 100)
      returning id`;
    await auditar(tx, q, 'incluir', 'modelo_etiqueta', novo!.id, m as unknown as Record<string, unknown>);
    return novo!.id;
  }
  if (!UUID.test(id)) throw new ErroDominio('MODELO_NAO_ENCONTRADO', 'Modelo não encontrado. Recarregue a página.');
  const r = await tx`
    update modelo_etiqueta set nome = ${m.nome}, tamanho = ${m.tamanho}, campos = ${m.campos}, parcelas = ${m.parcelas}, copias = ${m.copias}
     where id = ${id} and uso = ${m.uso}`;
  if (r.count === 0) throw new ErroDominio('MODELO_NAO_ENCONTRADO', 'Modelo não encontrado. Recarregue a página.');
  await auditar(tx, q, 'alterar', 'modelo_etiqueta', id, m as unknown as Record<string, unknown>);
  return id;
}

export async function tornarPadrao(tx: Transacao, id: string, q: Quem): Promise<void> {
  const [m] = await tx<{ uso: string }[]>`select uso from modelo_etiqueta where id = ${UUID.test(id) ? id : null} for update`;
  if (!m) throw new ErroDominio('MODELO_NAO_ENCONTRADO', 'Modelo não encontrado. Recarregue a página.');
  await tx`update modelo_etiqueta set padrao = false where uso = ${m.uso} and padrao and id <> ${id}`;
  await tx`update modelo_etiqueta set padrao = true where id = ${id}`;
  await auditar(tx, q, 'padrao', 'modelo_etiqueta', id, {});
}

/** Tabela da maquininha padrão (para o preço parcelado), se houver. */
export async function tabelaDaMaquininhaPadrao(tx: Transacao): Promise<TabelaTaxas | null> {
  const [m] = await tx<{ debitoBps: number; creditoBps: number[] }[]>`
    select debito_bps as "debitoBps", credito_bps as "creditoBps" from maquininha where ativa and padrao limit 1`;
  return m ? { debitoBps: m.debitoBps, creditoBps: m.creditoBps } : null;
}

export async function caminhoDaLogo(tx: Transacao): Promise<string | null> {
  const [e] = await tx<{ logo: string | null }[]>`select logo_caminho as logo from empresa where id = empresa_atual()`;
  return e?.logo ?? null;
}

/**
 * Troca a logo: grava o caminho novo e envia o arquivo na mesma transação.
 * Devolve o caminho antigo, para apagar do armazém depois do commit.
 */
export async function trocarLogo(tx: Transacao, armazem: Armazem, bytes: Uint8Array, q: Quem): Promise<string | null> {
  const r = conferirFoto(bytes);
  if ('problema' in r) throw new ErroDominio(`LOGO_${r.problema}`, MENSAGEM_LOGO[r.problema]);
  const antigo = await caminhoDaLogo(tx);
  const caminho = `${q.empresaId}/logo/${randomUUID()}.${EXTENSAO[r.tipo]}`;
  await tx`update empresa set logo_caminho = ${caminho} where id = ${q.empresaId}`;
  await auditar(tx, q, 'logo_trocar', 'empresa', q.empresaId, { caminho });
  await armazem.enviar(caminho, bytes, r.tipo);
  return antigo;
}

export async function removerLogo(tx: Transacao, q: Quem): Promise<string | null> {
  const antigo = await caminhoDaLogo(tx);
  if (!antigo) return null;
  await tx`update empresa set logo_caminho = null where id = ${q.empresaId}`;
  await auditar(tx, q, 'logo_remover', 'empresa', q.empresaId, { caminho: antigo });
  return antigo;
}
