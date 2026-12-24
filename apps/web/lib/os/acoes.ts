'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ErroDominio, hojeNoFuso, itensAtivos, perguntaAntesDeMudarOs, STATUS_OS, type StatusOs } from '@gestorcell/core';
import { checklistDaLoja } from '@/lib/checklist/dados.ts';
import { revalidatePath } from 'next/cache';
import { contexto, exigirPermissao, exigirPermissaoConsulta } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { buscarClientes, criarClienteRapido, type ClienteNaVenda } from '@/lib/vendas/dados.ts';
import { abrirOsComOrcamento, anotarOs, aparelhoPorCodigo, atualizarOs, cancelarOs, mudarStatusOs, senhaCifradaDaOs, tokenDaOs, type AparelhoConhecido } from './dados.ts';
import { lerNovaOs } from './regras.ts';
import { cifrarSenha, decifrarSenha } from './segredo.ts';

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

// Cliente na OS: o técnico (que não vende) também busca e cadastra.
export async function buscarClientesOsAcao(texto: string): Promise<ClienteNaVenda[]> {
  const s = await exigirPermissao('os.criar');
  return comEmpresa(contexto(s), (tx) => buscarClientes(tx, String(texto ?? '')));
}

export async function criarClienteOsAcao(d: { nome: string; whatsapp: string; origem: string }): Promise<{ cliente?: ClienteNaVenda; erro?: string }> {
  const s = await exigirPermissao('os.criar');
  try {
    const cliente = await comEmpresa(contexto(s), (tx) => criarClienteRapido(tx, {
      nome: String(d?.nome ?? ''), whatsapp: String(d?.whatsapp ?? ''), origem: String(d?.origem ?? ''),
    }, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    return { cliente };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function aparelhoPorCodigoAcao(codigo: string): Promise<AparelhoConhecido | null> {
  const s = await exigirPermissao('os.criar');
  return comEmpresa(contexto(s), (tx) => aparelhoPorCodigo(tx, String(codigo ?? '')));
}

export async function abrirOsAcao(bruto: unknown): Promise<{ erro: string }> {
  const s = await exigirPermissao('os.criar');
  let id: string;
  try {
    id = await comEmpresa(contexto(s), async (tx) => {
      const os = lerNovaOs(bruto, await opcoesAtivas(tx, 'defeito'), hojeNoFuso(), itensAtivos(await checklistDaLoja(tx, 'os')));
      const cifrada = os.senha.valor ? cifrarSenha(os.senha.valor) : null;
      return (await abrirOsComOrcamento(tx, os, cifrada, { empresaId: s.empresaId, usuarioId: s.usuarioId })).id;
    });
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/assistencia');
  redirect(`/assistencia/${id}?nova=1`);
}

/** Mostra a senha do aparelho para quem mexe na OS; fica registrado na auditoria. */
export async function verSenhaAcao(id: string): Promise<{ senha?: string; erro?: string }> {
  const s = await exigirPermissao('os.criar');
  try {
    const c = await comEmpresa(contexto(s), (tx) => senhaCifradaDaOs(tx, String(id), { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    return c ? { senha: decifrarSenha(c) } : { erro: 'Esta OS não tem senha guardada.' };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

/** Link de acompanhamento para o cliente e a mensagem pronta do WhatsApp. */
export async function linkDaOsAcao(id: string): Promise<{ link?: string; whatsapp?: string; erro?: string }> {
  const s = await exigirPermissaoConsulta('os.ver');
  try {
    const h = await headers();
    const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
    const r = await comEmpresa(contexto(s), async (tx) => {
      const [o] = await tx<{ numero: number; cliente: string; whatsapp: string | null; loja: string }[]>`
        select o.numero::int as numero, c.nome as cliente, c.whatsapp, e.nome as loja
          from os o join pessoa c on c.empresa_id = o.empresa_id and c.id = o.cliente_id join empresa e on e.id = o.empresa_id
         where o.id = ${String(id)}`;
      if (!o) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
      return { ...o, token: await tokenDaOs(tx, String(id)) };
    });
    const link = `${origem}/acompanhar/${r.token}`;
    const primeiro = r.cliente.trim().split(/\s+/)[0];
    const texto = `Olá, ${primeiro}! Recebemos seu aparelho na ${r.loja} (OS ${String(r.numero).padStart(6, '0')}). Acompanhe por aqui:\n${link}`;
    return { link, whatsapp: linkWhatsapp(r.whatsapp, texto) };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export interface EstadoOs { ok?: string; erro?: string }

function revalidarOs(id: string) {
  revalidatePath('/assistencia');
  revalidatePath(`/assistencia/${id}`);
}

/** Mover no quadro ou na ficha. */
export async function mudarStatusOsAcao(_a: EstadoOs, form: FormData): Promise<EstadoOs> {
  const s = await exigirPermissao('os.criar');
  const id = String(form.get('id') ?? '');
  const para = String(form.get('para') ?? '');
  if (!(STATUS_OS as readonly string[]).includes(para) || para === 'cancelada') return { erro: 'Escolha para onde mover.' };
  if (para === 'aguardando_aprovacao') return { erro: 'Use "Enviar para o cliente aprovar", no Orçamento da ficha.' };
  // a tela pergunta antes do que não volta; sem a resposta, não grava
  const de = STATUS_OS.find((x) => x === form.get('de'));
  if (de && perguntaAntesDeMudarOs(de, para as StatusOs, '') && form.get('confirmar') !== 'sim') return { erro: 'Confirme a mudança antes de salvar.' };
  try {
    await comEmpresa(contexto(s), (tx) => mudarStatusOs(tx, id, para as StatusOs, String(form.get('nota') ?? '')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidarOs(id);
  return { ok: 'Situação atualizada.' };
}

/** Cancelar a OS: só quem tem a permissão (o Dono, por padrão), com motivo. */
export async function cancelarOsAcao(_a: EstadoOs, form: FormData): Promise<EstadoOs> {
  const s = await exigirPermissao('os.cancelar');
  const id = String(form.get('id') ?? '');
  try {
    await comEmpresa(contexto(s), (tx) => cancelarOs(tx, id, String(form.get('motivo') ?? '')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidarOs(id);
  // o bloco do formulário some com a OS cancelada: o aviso vai pelo endereço
  redirect(`/assistencia/${id}?cancelada=1`);
}

export async function anotarOsAcao(_a: EstadoOs, form: FormData): Promise<EstadoOs> {
  const s = await exigirPermissao('os.criar');
  const id = String(form.get('id') ?? '');
  try {
    await comEmpresa(contexto(s), (tx) => anotarOs(tx, id, String(form.get('nota') ?? ''), { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidarOs(id);
  return { ok: 'Anotação guardada.' };
}

export async function atualizarOsAcao(_a: EstadoOs, form: FormData): Promise<EstadoOs> {
  const s = await exigirPermissao('os.criar');
  const id = String(form.get('id') ?? '');
  const tecnico = String(form.get('tecnicoId') ?? '');
  const previsao = String(form.get('previsao') ?? '');
  try {
    if (previsao && !/^\d{4}-\d{2}-\d{2}$/.test(previsao)) throw new ErroDominio('PREVISAO_INVALIDA', 'Data de previsão inválida.');
    await comEmpresa(contexto(s), (tx) => atualizarOs(tx, id, { tecnicoId: /^[0-9a-f-]{36}$/i.test(tecnico) ? tecnico : null, previsao: previsao || null },
      { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidarOs(id);
  return { ok: 'OS atualizada.' };
}
