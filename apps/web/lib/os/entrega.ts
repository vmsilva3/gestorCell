// Entrega da OS: cobra o orçamento (mesmas contas da venda) e grava pela
// entregar_os, que confere os itens com o orçamento e gera a venda.
import {
  calcularVenda, conferirDesconto, ErroDominio, fimDaGarantia, hojeNoFuso, vendaFechada,
  type Centavos, type DescontoInformado, type PagamentoInformado,
} from '@gestorcell/core';
import { caixaAbertoId } from '../caixa/dados.ts';
import type { Transacao } from '../db/acesso.ts';
import { lojaPrincipal } from '../produtos/dados.ts';
import { configVenda, maquininhasTaxas } from '../vendas/dados.ts';
import { taxaDoPagamento, type MaquininhaTaxas, type PagamentoCarrinho } from '../vendas/regras.ts';
import { lerOrcamento, type ItemNaOs } from './orcamento.ts';
import { sinalDaOs } from './sinal.ts';

const UUID = /^[0-9a-f-]{36}$/i;

export async function garantiaReparoPadrao(tx: Transacao): Promise<number> {
  const [e] = await tx<{ d: number }[]>`select garantia_reparo_dias as d from empresa`;
  return e?.d ?? 90;
}

export interface Entrega {
  desconto: Centavos;
  pagamentos: PagamentoCarrinho[];
  laudo: string | null;
  garantiaDias: number;
}

/** Monta o corpo da registrar_venda com os itens do orçamento, na ordem dele. Puro. */
export function montarCobranca(
  itens: readonly ItemNaOs[], e: Entrega, maquininhas: readonly MaquininhaTaxas[], limiteBps: number, podeAcima: boolean,
  hoje: string, ids: { lojaId: string; caixaId: string }, sinal: Centavos = 0,
): Record<string, unknown> {
  const pagamentos: (PagamentoInformado & { maquininhaId?: string })[] = [...(sinal > 0 ? [{ forma: 'sinal' as const, valor: sinal }] : []), ...e.pagamentos.map((p) => {
    const taxaBps = taxaDoPagamento(p, maquininhas);
    return {
      forma: p.forma, valor: p.valor,
      ...(p.forma === 'credito' ? { parcelas: p.parcelas ?? 1 } : {}),
      ...(taxaBps !== undefined ? { taxaBps } : {}),
      ...(p.maquininhaId && (p.forma === 'debito' || p.forma === 'credito') ? { maquininhaId: p.maquininhaId } : {}),
    };
  })];
  const desconto: DescontoInformado | null = e.desconto > 0 ? { tipo: 'valor', valor: e.desconto } : null;
  const v = calcularVenda({
    itens: itens.map((i) => ({ chave: i.id, quantidade: i.quantidade, precoUnitario: i.precoUnitario, custoUnitario: 0 })),
    desconto, pagamentos,
  });
  conferirDesconto(v.descontoBps, limiteBps, podeAcima);
  if (!vendaFechada(v)) throw new ErroDominio('PAGAMENTO_INCOMPLETO', 'Os pagamentos não fecham o total do reparo.');
  const fim = e.garantiaDias > 0 ? fimDaGarantia(hoje, e.garantiaDias) : null;
  return {
    loja_id: ids.lojaId,
    caixa_id: ids.caixaId,
    subtotal: v.subtotal,
    desconto: v.desconto,
    total: v.total,
    itens: v.itens.map((c, n) => {
      const i = itens[n]!;
      return {
        ...(i.tipo === 'peca' ? { produto_id: i.produtoId } : { descricao: i.descricao }),
        quantidade: c.quantidade, preco_unitario: c.precoUnitario, desconto: c.desconto, total: c.total,
        ...(fim ? { garantia_fim: fim } : {}),
      };
    }),
    pagamentos: v.pagamentos.map((p) => ({
      forma: p.forma, valor: p.valor,
      ...(p.parcelas ? { parcelas: p.parcelas } : {}),
      ...(p.forma === 'debito' || p.forma === 'credito'
        ? { maquininha_id: (p as typeof p & { maquininhaId?: string }).maquininhaId, taxa_bps: p.taxaBps, taxa: p.taxa } : {}),
    })),
  };
}

export async function entregarOs(
  tx: Transacao, osId: string, e: Entrega, pode: { vender: boolean; descontoAcima: boolean },
): Promise<{ vendaId: string | null; vendaNumero: number | null }> {
  if (!UUID.test(osId)) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  const [o] = await tx<{ status: string }[]>`select status from os where id = ${osId}`;
  if (!o) throw new ErroDominio('OS_NAO_ENCONTRADA', 'OS não encontrada.');
  const orc = await lerOrcamento(tx, osId);
  const cobrar = o.status === 'pronto' && orc !== null && orc.total > 0;
  let corpo: Record<string, unknown> | null = null;
  if (cobrar) {
    if (!pode.vender) throw new ErroDominio('SEM_PERMISSAO_VENDER', 'Seu perfil não pode receber pagamento. Peça a quem vende para entregar.');
    const caixaId = await caixaAbertoId(tx);
    if (!caixaId) throw new ErroDominio('CAIXA_FECHADO', 'Abra o caixa para receber o pagamento da OS.');
    const [maquininhas, config, lojaId] = [await maquininhasTaxas(tx), await configVenda(tx), await lojaPrincipal(tx)];
    const sinal = await sinalDaOs(tx, osId);
    corpo = montarCobranca(orc.itens, e, maquininhas, config.descontoMaximoBps, pode.descontoAcima, hojeNoFuso(), { lojaId, caixaId }, sinal?.valor ?? 0);
  }
  const [r] = await tx<{ r: { venda_id: string | null; venda_numero: number | null } }[]>`
    select entregar_os(${osId}, ${corpo ? tx.json(corpo as never) : null}, ${e.laudo}, ${e.garantiaDias}) as r`;
  return { vendaId: r?.r.venda_id ?? null, vendaNumero: r?.r.venda_numero === null || r?.r.venda_numero === undefined ? null : Number(r.r.venda_numero) };
}
