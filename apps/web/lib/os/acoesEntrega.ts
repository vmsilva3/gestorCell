'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio, lerDiasGarantiaReparo, lerLaudo, lerReais, pode } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { lerCarrinho } from '@/lib/vendas/regras.ts';
import { entregarOs } from './entrega.ts';

export interface EstadoEntrega { ok?: string; erro?: string; vendaId?: string | null }

/** Entrega a OS: cobra o orçamento (se houver), grava laudo e garantia e marca como entregue. */
export async function entregarOsAcao(bruto: unknown): Promise<EstadoEntrega> {
  const s = await exigirPermissao('os.criar');
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  const id = typeof o.osId === 'string' ? o.osId : '';
  try {
    const descontoTexto = typeof o.desconto === 'string' ? o.desconto.trim() : '';
    const desconto = descontoTexto ? lerReais(descontoTexto) : 0;
    if (desconto < 0) throw new ErroDominio('DESCONTO_INVALIDO', 'O desconto não pode ser negativo.');
    const { pagamentos } = lerCarrinho({ pagamentos: o.pagamentos }, []);
    const entrega = {
      desconto, pagamentos,
      laudo: lerLaudo(typeof o.laudo === 'string' ? o.laudo : ''),
      garantiaDias: lerDiasGarantiaReparo(typeof o.garantia === 'string' ? o.garantia : String(o.garantia ?? '')),
    };
    const r = await comEmpresa(contexto(s), (tx) => entregarOs(tx, id, entrega, {
      vender: pode(s.permissoes, 'venda.criar'), descontoAcima: pode(s.permissoes, 'venda.desconto_acima_limite'),
    }));
    revalidatePath('/assistencia');
    revalidatePath(`/assistencia/${id}`);
    revalidatePath('/caixa');
    return { ok: r.vendaNumero ? `OS entregue. Pagamento registrado na VD ${String(r.vendaNumero).padStart(6, '0')}.` : 'OS entregue.', vendaId: r.vendaId };
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message }; }
    throw e;
  }
}
