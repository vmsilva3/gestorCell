'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ErroDominio, hojeNoFuso, lerCustoVenda, lerPercentual, pode } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import {
  buscarClientes, buscarParaVenda, cancelarVenda, criarClienteRapido, devolverItens, finalizarVenda, retratoParaVenda, salvarConfigVenda,
  type ClienteNaVenda, type ItemParaVenda, type RetratoParaVenda,
} from './dados.ts';
import { enviarVendaGuardada } from './guardada.ts';
import { descartarEspera, guardarEspera, lerEstadoPdv } from './espera.ts';
import { adicionarCusto, contasParaCusto, removerCusto, type ContaParaCusto } from './custos.ts';
import { custosDoCarrinho, lerCarrinho, type Permissoes } from './regras.ts';
import { checklistDaLoja } from '../checklist/dados.ts';

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

function permissoesDaVenda(p: readonly string[]): Permissoes {
  return {
    editarPreco: pode(p, 'venda.editar_preco'),
    descontoAcimaDoLimite: pode(p, 'venda.desconto_acima_limite'),
    verLucro: pode(p, 'dados.custo_lucro'),
    lancarContas: pode(p, 'financeiro.editar'),
  };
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

export async function finalizarVendaAcao(carrinhoBruto: unknown, esperaId: string | null = null, orcamentoId: string | null = null): Promise<{ erro: string }> {
  const s = await exigirPermissao('venda.criar');
  let vendaId: string;
  try {
    const r = await comEmpresa(contexto(s), async (tx) => finalizarVenda(tx, lerCarrinho(carrinhoBruto, await checklistDaLoja(tx, 'troca')), permissoesDaVenda(s.permissoes), typeof esperaId === 'string' ? esperaId : null, typeof orcamentoId === 'string' ? orcamentoId : null));
    vendaId = r.vendaId;
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/caixa');
  revalidatePath('/estoque');
  redirect(`/vendas/${vendaId}?nova=1`);
}

/** Cópia do que está à venda, para o PDV buscar quando a internet cair. */
export async function retratoParaVendaAcao(): Promise<RetratoParaVenda> {
  const s = await exigirPermissao('venda.criar');
  return comEmpresa(contexto(s), (tx) => retratoParaVenda(tx, pode(s.permissoes, 'dados.custo_lucro')));
}

export type ResultadoEnvio =
  | { ok: true; vendaId: string; numero: number; repetida: boolean }
  /** `pendente`: problema de regra (fica para alguém resolver); sem ele, tenta de novo depois. */
  | { ok: false; erro: string; pendente: boolean };

/**
 * Envia a venda feita sem internet (ou finaliza a pendência pelo Vender, com
 * `vendidaEm` e `caixaId` nulos). A mesma chave não grava duas vezes. Não
 * redireciona: a tela tira a venda do aparelho quando o envio dá certo.
 */
export async function enviarVendaGuardadaAcao(chave: string, carrinhoBruto: unknown, vendidaEm: string | null, caixaId: string | null): Promise<ResultadoEnvio> {
  try {
    // dentro do try: com a loja só para consulta, a venda fica guardada com o aviso
    const s = await exigirPermissao('venda.criar');
    const r = await comEmpresa(contexto(s), async (tx) => enviarVendaGuardada(tx, lerCarrinho(carrinhoBruto, await checklistDaLoja(tx, 'troca')), permissoesDaVenda(s.permissoes), {
      chave: String(chave ?? ''),
      vendidaEm: typeof vendidaEm === 'string' ? new Date(vendidaEm) : null,
      caixaId: typeof caixaId === 'string' && /^[0-9a-f-]{36}$/i.test(caixaId) ? caixaId : null,
    }));
    revalidatePath('/caixa');
    revalidatePath('/estoque');
    revalidatePath('/vendas');
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message, pendente: true };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false, erro: e.message, pendente: false }; }
    throw e;
  }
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

/** Guarda o carrinho para retomar depois. Com `seguir`, não volta ao Vender: a pessoa estava indo para outra tela. */
export async function guardarEsperaAcao(estadoBruto: unknown, total: number, seguir = false): Promise<{ erro?: string }> {
  const s = await exigirPermissao('venda.criar');
  try {
    const estado = lerEstadoPdv(estadoBruto);
    custosDoCarrinho(estado.custos ?? [], [], permissoesDaVenda(s.permissoes));
    await comEmpresa(contexto(s), (tx) => guardarEspera(tx, estado, Number.isSafeInteger(total) ? total : 0, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  if (seguir === true) return {};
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
  if (form.get('confirmar') !== 'sim') return { erro: 'Confirme na janela para cancelar a venda.' };
  try {
    await comEmpresa(contexto(s), (tx) => cancelarVenda(tx, id, String(form.get('motivo') ?? '')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/caixa');
  revalidatePath('/estoque');
  revalidatePath('/vendas');
  redirect(`/vendas/${id}?cancelada=1`);
}

export interface EstadoDevolver { erro?: string }

/** Devolução parcial: itens e quantidades vêm como JSON; o banco confere tudo de novo. */
export async function devolverItensAcao(_a: EstadoDevolver, form: FormData): Promise<EstadoDevolver> {
  const s = await exigirPermissao('venda.cancelar');
  const vendaId = String(form.get('id') ?? '');
  if (form.get('confirmar') !== 'sim') return { erro: 'Confirme na janela para devolver.' };
  let itens: { vendaItemId: number; quantidade: number }[] = [];
  try {
    const bruto = JSON.parse(String(form.get('itens') ?? '[]')) as unknown;
    if (Array.isArray(bruto)) {
      itens = bruto.slice(0, 200).map((x) => ({ vendaItemId: Number((x as Record<string, unknown>).vendaItemId), quantidade: Number((x as Record<string, unknown>).quantidade) }))
        .filter((x) => Number.isSafeInteger(x.vendaItemId) && Number.isSafeInteger(x.quantidade) && x.quantidade > 0);
    }
  } catch { itens = []; }
  if (itens.length === 0) return { erro: 'Escolha o que o cliente está devolvendo.' };
  const forma = form.get('forma') === 'pix' ? 'pix' : 'dinheiro';
  const destino = form.get('destino') === 'disponivel' ? 'disponivel' : 'em_revisao';
  let valor = 0;
  try {
    ({ valor } = await comEmpresa(contexto(s), (tx) => devolverItens(tx, { vendaId, motivo: String(form.get('motivo') ?? ''), forma, destino, itens })));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/caixa');
  revalidatePath('/estoque');
  revalidatePath('/vendas');
  redirect(`/vendas/${vendaId}?devolvida=${valor}`);
}

/** Contas a pagar já lançadas que podem virar custo da venda. */
export async function contasParaCustoAcao(): Promise<ContaParaCusto[]> {
  const s = await exigirPermissao('financeiro.editar');
  if (!pode(s.permissoes, 'dados.custo_lucro')) return [];
  return comEmpresa(contexto(s), (tx) => contasParaCusto(tx, hojeNoFuso()));
}

/** Ficha da venda › "Adicionar custo" (o frete que chega no dia seguinte, o brinde esquecido). */
export async function adicionarCustoAcao(vendaId: string, bruto: unknown): Promise<{ erro?: string }> {
  const s = await exigirPermissao('dados.custo_lucro');
  try {
    const custo = lerCustoVenda(bruto);
    custosDoCarrinho([custo], [], permissoesDaVenda(s.permissoes));
    await comEmpresa(contexto(s), (tx) => adicionarCusto(tx, String(vendaId ?? ''), custo, hojeNoFuso()));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/vendas');
  revalidatePath('/financeiro');
  return {};
}

export async function removerCustoAcao(vendaId: string, custoId: string): Promise<{ erro?: string }> {
  const s = await exigirPermissao('dados.custo_lucro');
  try {
    await comEmpresa(contexto(s), (tx) => removerCusto(tx, String(vendaId ?? ''), String(custoId ?? '')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/vendas');
  revalidatePath('/financeiro');
  return {};
}
