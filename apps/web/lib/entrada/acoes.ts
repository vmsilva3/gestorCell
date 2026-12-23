'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio, type ProblemaLinha } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { montarEntrada, type DadosFormulario, type LinhaFormulario } from './formulario.ts';
import { criarClienteRapido } from '@/lib/vendas/dados.ts';
import { desfazerCompra } from './compra.ts';
import { buscarVendedores, conferirDuplicados, configDaEntrada, opcoesDaEntrada, salvarEntrada, type VendedorCliente } from './salvar.ts';

export interface EstadoEntrada {
  problemas?: ProblemaLinha[];
  erroGeral?: string;
  /** Entrada salva: a tela apaga o rascunho e abre este endereço (um redirect aqui não daria essa certeza a ela). */
  destino?: string;
}

const MAX_LINHAS = 200;

function texto(v: unknown, max = 200): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

/** O formulário chega como JSON num campo escondido; só aproveitamos textos conhecidos. */
function lerDados(bruto: unknown): DadosFormulario | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const o = bruto as Record<string, unknown>;
  if (!Array.isArray(o.itens) || o.itens.length > MAX_LINHAS) return null;
  const itens: LinhaFormulario[] = o.itens.map((l) => {
    const x = (l && typeof l === 'object' ? l : {}) as Record<string, unknown>;
    return {
      modeloId: texto(x.modeloId, 80), imei: texto(x.imei, 40), serial: texto(x.serial, 40), condicao: texto(x.condicao, 20),
      bateria: texto(x.bateria, 5), custo: texto(x.custo, 20), preco: texto(x.preco, 20),
      ...(lerMarcados(x.checklist) ? { checklist: lerMarcados(x.checklist)! } : {}),
    };
  });
  return {
    tipo: texto(o.tipo, 10), fornecedorId: texto(o.fornecedorId, 40), fornecedorNovo: texto(o.fornecedorNovo, 160),
    data: texto(o.data, 10), moeda: texto(o.moeda, 3), cotacao: texto(o.cotacao, 10), custosExtras: texto(o.custosExtras, 20),
    margem: texto(o.margem, 6), statusInicial: texto(o.statusInicial, 12), pagamento: texto(o.pagamento, 10), contaPagamento: texto(o.contaPagamento, 40),
    vencimento: texto(o.vencimento, 10), observacao: texto(o.observacao, 500), imeiPendente: texto(o.imeiPendente, 3),
    clienteId: texto(o.clienteId, 40), clienteCpf: texto(o.clienteCpf, 20), formaCompra: texto(o.formaCompra, 10), itens,
  };
}

/** Checklist da compra de cliente: só chaves curtas com true/false. */
function lerMarcados(v: unknown): Record<string, boolean> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).slice(0, 30)
    .filter(([k, x]) => k.length <= 20 && typeof x === 'boolean') as [string, boolean][]);
}

/** Data de hoje no fuso da loja (São Paulo por padrão). */
function hojeEmSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export async function salvarEntradaAcao(_anterior: EstadoEntrada, form: FormData): Promise<EstadoEntrada> {
  const s = await exigirPermissao('estoque.entrada');
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(form.get('dados') ?? ''));
  } catch {
    bruto = null;
  }
  const dados = lerDados(bruto);
  if (!dados) return { erroGeral: `Não deu para ler o formulário. Recarregue a página (até ${MAX_LINHAS} aparelhos por entrada).` };

  const config = await comEmpresa(contexto(s), (tx) => configDaEntrada(tx));
  const m = montarEntrada(dados, hojeEmSaoPaulo(), config);
  if (!m.ok) return { problemas: m.problemas };

  let numero: number;
  let entradaId: string;
  try {
    const r = await comEmpresa(contexto(s), async (tx) => {
      const duplicados = await conferirDuplicados(tx, m.entrada);
      if (duplicados.length > 0) return { duplicados };
      const op = await opcoesDaEntrada(tx);
      return { salva: await salvarEntrada(tx, m.entrada, op.lojaId, s.empresaId) };
    });
    if ('duplicados' in r) return { problemas: r.duplicados };
    numero = r.salva.numero;
    entradaId = r.salva.entradaId;
  } catch (e) {
    if (e instanceof ErroDominio) return { erroGeral: e.message };
    if (e instanceof ErroBancoInesperado) {
      console.error(e.cause);
      return { erroGeral: e.message };
    }
    throw e;
  }
  const etiquetas = form.get('etiquetas') === '1';
  // compra de cliente: abre o termo para o cliente assinar (de lá saem as etiquetas)
  if (m.entrada.tipo === 'cliente') return { destino: `/termo-compra/${entradaId}${etiquetas ? '?etiquetas=1' : ''}` };
  // "Imprimir etiquetas ao salvar": vai direto para as etiquetas desta entrada
  return { destino: etiquetas ? `/etiquetas?entrada=${numero}` : `/estoque?entrada=${numero}` };
}

/** Compra de cliente: acha quem está vendendo o aparelho. */
export async function buscarVendedoresAcao(texto: string): Promise<VendedorCliente[]> {
  const s = await exigirPermissao('estoque.entrada');
  return comEmpresa(contexto(s), (tx) => buscarVendedores(tx, String(texto ?? '')));
}

/** Compra de cliente: cadastro rápido de quem vende (nome e WhatsApp); o CPF vai no formulário. */
export async function criarVendedorAcao(d: { nome: string; whatsapp: string }): Promise<{ cliente?: VendedorCliente; erro?: string }> {
  const s = await exigirPermissao('estoque.entrada');
  try {
    const cliente = await comEmpresa(contexto(s), async (tx) => {
      const c = await criarClienteRapido(tx, { nome: String(d?.nome ?? ''), whatsapp: String(d?.whatsapp ?? ''), origem: '' },
        { empresaId: s.empresaId, usuarioId: s.usuarioId });
      // WhatsApp de um cliente que já existe: volta o cadastro dele, com o CPF se tiver
      const [v] = await tx<VendedorCliente[]>`select id, nome, whatsapp, documento from pessoa where id = ${c.id}`;
      return v ?? { id: c.id, nome: c.nome, whatsapp: c.whatsapp, documento: null };
    });
    return { cliente };
  } catch (e) {
    if (e instanceof ErroDominio || e instanceof ErroBancoInesperado) return { erro: e.message };
    throw e;
  }
}

export interface EstadoDesfazer { erro?: string; feito?: string }

/** Desfaz a compra de cliente: só com o mesmo caixa aberto e os aparelhos parados no estoque (o banco confere). */
export async function desfazerCompraAcao(_anterior: EstadoDesfazer, form: FormData): Promise<EstadoDesfazer> {
  const s = await exigirPermissao('estoque.baixa');
  const id = String(form.get('id') ?? '');
  const motivo = String(form.get('motivo') ?? '').trim().slice(0, 300);
  if (!motivo) return { erro: 'Diga por que a compra está sendo desfeita.' };
  try {
    const r = await comEmpresa(contexto(s), (tx) => desfazerCompra(tx, id, motivo));
    revalidatePath(`/termo-compra/${id}`);
    return { feito: `Compra EN ${String(r.numero).padStart(6, '0')} desfeita: o dinheiro voltou ao caixa e ${r.itens === 1 ? 'o aparelho saiu' : `os ${r.itens} aparelhos saíram`} do estoque.` };
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    if (e instanceof ErroBancoInesperado) {
      console.error(e.cause);
      return { erro: e.message };
    }
    throw e;
  }
}
