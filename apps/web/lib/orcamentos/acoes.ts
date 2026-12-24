'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ErroDominio, pode } from '@gestorcell/core';
import { contexto, exigirPermissao, exigirPermissaoConsulta } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { linkWhatsapp } from '@/lib/recibo/regras.ts';
import { custosGuardados, descartarEspera, lerEstadoPdv } from '@/lib/vendas/espera.ts';
import { custosDoCarrinho } from '@/lib/vendas/regras.ts';
import { cancelarOrcamento, orcamentoParaEnviar, tokenDoOrcamento, salvarOrcamento } from './dados.ts';
import { mensagemOrcamento } from './regras.ts';

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

/** PDV › "Salvar como orçamento". Veio de uma venda em espera: ela sai da lista. */
export async function salvarOrcamentoAcao(estadoBruto: unknown, dias: number, esperaId: string | null): Promise<{ erro: string }> {
  const s = await exigirPermissao('venda.criar');
  let numero: number;
  try {
    const estado = lerEstadoPdv(estadoBruto);
    ({ numero } = await comEmpresa(contexto(s), async (tx) => {
      const permissoes = {
        editarPreco: pode(s.permissoes, 'venda.editar_preco'),
        descontoAcimaDoLimite: pode(s.permissoes, 'venda.desconto_acima_limite'),
        verLucro: pode(s.permissoes, 'dados.custo_lucro'),
        lancarContas: pode(s.permissoes, 'financeiro.editar'),
      };
      // ficam guardados com o orçamento, só para a loja: o cliente vê o resumo, que não tem custo
      const custos = custosDoCarrinho(estado.custos ?? [], await custosGuardados(tx, typeof esperaId === 'string' ? esperaId : null, null), permissoes);
      const o = await salvarOrcamento(tx, { ...estado, custos }, Number(dias), permissoes, { empresaId: s.empresaId, usuarioId: s.usuarioId });
      if (typeof esperaId === 'string') await descartarEspera(tx, esperaId);
      return o;
    }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/vendas/orcamentos');
  redirect(pode(s.permissoes, 'venda.ver') ? `/vendas/orcamentos?salvo=${numero}` : `/vender?orcado=${numero}`);
}

/** Link do cliente e a mensagem pronta do WhatsApp. */
export async function linkDoOrcamentoAcao(id: string): Promise<{ link?: string; whatsapp?: string; erro?: string }> {
  const s = await exigirPermissaoConsulta('venda.ver');
  try {
    const h = await headers();
    const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
    const o = await comEmpresa(contexto(s), async (tx) => ({ ...(await orcamentoParaEnviar(tx, String(id))), token: await tokenDoOrcamento(tx, String(id)) }));
    const link = `${origem}/o/${o.token}`;
    return { link, whatsapp: linkWhatsapp(o.whatsapp, mensagemOrcamento(o, link)) };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export interface EstadoCancelarOrcamento { ok?: string; erro?: string }

export async function cancelarOrcamentoAcao(_a: EstadoCancelarOrcamento, form: FormData): Promise<EstadoCancelarOrcamento> {
  const s = await exigirPermissao('venda.criar');
  try {
    await comEmpresa(contexto(s), (tx) => cancelarOrcamento(tx, String(form.get('id') ?? '')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  redirect('/vendas/orcamentos?cancelado=1');
}
