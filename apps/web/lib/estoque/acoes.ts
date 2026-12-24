'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { mudarPrecos, PRECOS_DESATUALIZADOS } from './mudar-precos.ts';
import { lerPedidoPrecos } from './precos.ts';

export type RespostaPrecos = { ok: true; salvos: number } | { ok: false; erro: string; desatualizado: boolean };

/** Mesma permissão de mudar o preço na ficha (decisão do dono, 24/12/2026). */
export async function mudarPrecosAcao(bruto: unknown): Promise<RespostaPrecos> {
  try {
    const s = await exigirPermissao('estoque.editar');
    const pedido = lerPedidoPrecos(bruto);
    const salvos = await comEmpresa(contexto(s), (tx) => mudarPrecos(tx, pedido, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    revalidatePath('/estoque', 'layout');
    return { ok: true, salvos };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message, desatualizado: e.codigo === PRECOS_DESATUALIZADOS || e.codigo === 'APARELHO_NAO_ENCONTRADO' };
    if (e instanceof ErroBancoInesperado) {
      console.error(e.cause);
      return { ok: false, erro: e.message, desatualizado: false };
    }
    throw e;
  }
}
