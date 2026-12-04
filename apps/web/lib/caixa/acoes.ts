'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ErroDominio, FORMAS_PAGAMENTO, lerReais, type PorForma } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { abrirCaixa, fecharCaixa, movimentarCaixa } from './dados.ts';
import { salvarWhatsappDono } from './painel.ts';

export interface EstadoCaixa { ok?: string; erro?: string; vez?: number }

function tratar(e: unknown, vez?: number): EstadoCaixa {
  const extra = vez === undefined ? {} : { vez };
  if (e instanceof ErroDominio) return { erro: e.message, ...extra };
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { erro: e.message, ...extra }; }
  throw e;
}

/** "200,00" → 20000; vazio vale o padrão. */
function valor(texto: FormDataEntryValue | null, vazio: number | null): number {
  const t = String(texto ?? '').trim();
  if (!t) {
    if (vazio === null) throw new ErroDominio('VALOR_VAZIO', 'Informe o valor.');
    return vazio;
  }
  const v = lerReais(t);
  if (v < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O valor não pode ser negativo.');
  return v;
}

export async function abrirCaixaAcao(_a: EstadoCaixa, form: FormData): Promise<EstadoCaixa> {
  const s = await exigirPermissao('venda.criar');
  try {
    const troco = valor(form.get('troco'), 0);
    await comEmpresa(contexto(s), (tx) => abrirCaixa(tx, troco, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/', 'layout'); // o aviso do menu também
  return { ok: 'Caixa aberto.' };
}

export async function movimentarCaixaAcao(anterior: EstadoCaixa, form: FormData): Promise<EstadoCaixa> {
  const s = await exigirPermissao('venda.criar');
  const vez = (anterior.vez ?? 0) + 1;
  const tipo = form.get('tipo') === 'sangria' ? 'sangria' : 'suprimento';
  try {
    const v = valor(form.get('valor'), null);
    await comEmpresa(contexto(s), (tx) => movimentarCaixa(tx, tipo, v, String(form.get('descricao') ?? ''), { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e, vez);
  }
  revalidatePath('/caixa');
  return { ok: tipo === 'sangria' ? 'Sangria registrada.' : 'Suprimento registrado.', vez };
}

export async function fecharCaixaAcao(_a: EstadoCaixa, form: FormData): Promise<EstadoCaixa> {
  const s = await exigirPermissao('venda.criar');
  const id = String(form.get('id') ?? '');
  try {
    const contado: Partial<PorForma> = {};
    for (const f of FORMAS_PAGAMENTO) {
      const t = form.get(`contado_${f}`);
      if (t !== null) contado[f] = valor(t, f === 'dinheiro' ? null : 0);
    }
    await comEmpresa(contexto(s), (tx) => fecharCaixa(tx, id, contado, String(form.get('motivo') ?? ''), { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/caixa');
  revalidatePath('/', 'layout'); // o aviso do menu também
  redirect(`/caixa/${id}?fechado=1`);
}

/** WhatsApp do dono, que recebe o resumo do fechamento (Configurações › Loja). Vazio apaga. */
export async function salvarWhatsappDonoAcao(_a: EstadoCaixa, form: FormData): Promise<EstadoCaixa> {
  const s = await exigirPermissao('config.loja');
  try {
    const n = await comEmpresa(contexto(s), (tx) => salvarWhatsappDono(tx, String(form.get('whatsappDono') ?? ''), { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    revalidatePath('/configuracoes');
    return { ok: n ? 'WhatsApp do dono salvo.' : 'WhatsApp do dono apagado. O resumo abre o WhatsApp para escolher o contato.' };
  } catch (e) {
    return tratar(e);
  }
}
