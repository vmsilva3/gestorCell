'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ErroDominio, lerPercentual, pode } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import {
  buscarClientes, buscarParaVenda, cancelarVenda, criarClienteRapido, finalizarVenda, salvarConfigVenda,
  type ClienteNaVenda, type ItemParaVenda,
} from './dados.ts';
import { descartarEspera, guardarEspera, lerEstadoPdv } from './espera.ts';
import { lerCarrinho } from './regras.ts';

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

export async function buscarParaVendaAcao(texto: string): Promise<ItemParaVenda[]> {
  const s = await exigirPermissao('venda.criar');
  return comEmpresa(contexto(s), (tx) => buscarParaVenda(tx, String(texto ?? ''), pode(s.permissoes, 'dados.custo_lucro')));
}

export async function buscarClientesAcao(texto: string): Promise<ClienteNaVenda[]> {
  const s = await exigirPermissao('venda.criar');
  return comEmpresa(contexto(s), (tx) => buscarClientes(tx, String(texto ?? '')));
}

export async function criarClienteAcao(d: { nome: string; whatsapp: string; origem: string }): Promise<{ cliente?: ClienteNaVenda; erro?: string }> {
  const s = await exigirPermissao('venda.criar');
  try {
    const cliente = await comEmpresa(contexto(s), (tx) => criarClienteRapido(tx, {
      nome: String(d?.nome ?? ''), whatsapp: String(d?.whatsapp ?? ''), origem: String(d?.origem ?? ''),
    }, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    return { cliente };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export async function finalizarVendaAcao(carrinhoBruto: unknown, esperaId: string | null = null): Promise<{ erro: string }> {
  const s = await exigirPermissao('venda.criar');
  let vendaId: string;
  try {
    const carrinho = lerCarrinho(carrinhoBruto);
    const r = await comEmpresa(contexto(s), (tx) => finalizarVenda(tx, carrinho, {
      editarPreco: pode(s.permissoes, 'venda.editar_preco'),
      descontoAcimaDoLimite: pode(s.permissoes, 'venda.desconto_acima_limite'),
    }, typeof esperaId === 'string' ? esperaId : null));
    vendaId = r.vendaId;
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/caixa');
  revalidatePath('/estoque');
  redirect(`/vendas/${vendaId}?nova=1`);
}

export interface EstadoConfigVenda { ok?: string; erro?: string }

function dias(texto: FormDataEntryValue | null, campo: string): number {
  const t = String(texto ?? '').trim();
  if (!/^\d{1,4}$/.test(t) || Number(t) > 3650) throw new ErroDominio('GARANTIA_INVALIDA', `Garantia de ${campo}: de 0 a 3650 dias.`);
  return Number(t);
}

export async function salvarConfigVendaAcao(_a: EstadoConfigVenda, form: FormData): Promise<EstadoConfigVenda> {
  const s = await exigirPermissao('config.loja');
  try {
    const config = {
      descontoMaximoBps: lerPercentual(String(form.get('descontoMaximo') ?? ''), 'limite de desconto'),
      garantiaDias: {
        lacrado: dias(form.get('garantiaLacrado'), 'lacrado'),
        seminovo: dias(form.get('garantiaSeminovo'), 'seminovo'),
        usado: dias(form.get('garantiaUsado'), 'usado'),
        produto: dias(form.get('garantiaProduto'), 'acessórios'),
      },
    };
    const reparo = dias(form.get('garantiaReparo'), 'reparo (assistência)');
    await comEmpresa(contexto(s), async (tx) => {
      await salvarConfigVenda(tx, config, { empresaId: s.empresaId, usuarioId: s.usuarioId });
      await tx`update empresa set garantia_reparo_dias = ${reparo}`;
    });
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/configuracoes');
  return { ok: 'Garantia e desconto salvos.' };
}

/** Guarda o carrinho para retomar depois (orçamento ou pedido). */
export async function guardarEsperaAcao(estadoBruto: unknown, total: number): Promise<{ erro: string }> {
  const s = await exigirPermissao('venda.criar');
  try {
    const estado = lerEstadoPdv(estadoBruto);
    await comEmpresa(contexto(s), (tx) => guardarEspera(tx, estado, Number.isSafeInteger(total) ? total : 0, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  redirect('/vender?guardada=1');
}

export async function descartarEsperaAcao(form: FormData): Promise<void> {
  const s = await exigirPermissao('venda.criar');
  await comEmpresa(contexto(s), (tx) => descartarEspera(tx, String(form.get('id') ?? '')));
  revalidatePath('/vender');
}

export interface EstadoCancelar { erro?: string }

export async function cancelarVendaAcao(_a: EstadoCancelar, form: FormData): Promise<EstadoCancelar> {
  const s = await exigirPermissao('venda.cancelar');
  const id = String(form.get('id') ?? '');
  if (form.get('confirmar') !== 'sim') return { erro: 'Marque a confirmação para cancelar.' };
  try {
    await comEmpresa(contexto(s), (tx) => cancelarVenda(tx, id, String(form.get('motivo') ?? '')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/caixa');
  revalidatePath('/vendas');
  redirect(`/vendas/${id}?cancelada=1`);
}
