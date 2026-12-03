'use server';

import { redirect } from 'next/navigation';
import { ErroDominio, type ProblemaLinha } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { montarEntrada, type DadosFormulario, type LinhaFormulario } from './formulario.ts';
import { conferirDuplicados, opcoesDaEntrada, salvarEntrada } from './salvar.ts';

export interface EstadoEntrada {
  problemas?: ProblemaLinha[];
  erroGeral?: string;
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
    };
  });
  return {
    tipo: texto(o.tipo, 10), fornecedorId: texto(o.fornecedorId, 40), fornecedorNovo: texto(o.fornecedorNovo, 160),
    data: texto(o.data, 10), moeda: texto(o.moeda, 3), cotacao: texto(o.cotacao, 10), custosExtras: texto(o.custosExtras, 20),
    margem: texto(o.margem, 6), statusInicial: texto(o.statusInicial, 12), pagamento: texto(o.pagamento, 10),
    vencimento: texto(o.vencimento, 10), observacao: texto(o.observacao, 500), imeiPendente: texto(o.imeiPendente, 3), itens,
  };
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

  const m = montarEntrada(dados, hojeEmSaoPaulo());
  if (!m.ok) return { problemas: m.problemas };

  let numero: number;
  try {
    const r = await comEmpresa(contexto(s), async (tx) => {
      const duplicados = await conferirDuplicados(tx, m.entrada);
      if (duplicados.length > 0) return { duplicados };
      const op = await opcoesDaEntrada(tx);
      return { salva: await salvarEntrada(tx, m.entrada, op.lojaId, s.empresaId) };
    });
    if ('duplicados' in r) return { problemas: r.duplicados };
    numero = r.salva.numero;
  } catch (e) {
    if (e instanceof ErroDominio) return { erroGeral: e.message };
    if (e instanceof ErroBancoInesperado) {
      console.error(e.cause);
      return { erroGeral: e.message };
    }
    throw e;
  }
  // "Imprimir etiquetas ao salvar": vai direto para as etiquetas desta entrada
  redirect(form.get('etiquetas') === '1' ? `/etiquetas?entrada=${numero}` : `/estoque?entrada=${numero}`);
}
