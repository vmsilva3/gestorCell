'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { ErroDominio, lerWhatsapp } from '@gestorcell/core';
import { contexto, exigirPermissao, exigirPermissaoConsulta } from '@/lib/auth/sessao.ts';
import { origemDoApp } from '@/lib/cadastro/regras.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { reciboDaVenda, salvarConfigRecibo, tokenDoRecibo } from './dados.ts';
import { linkWhatsapp, mensagemRecibo } from './regras.ts';

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}

/** Link do recibo para o cliente e a mensagem pronta do WhatsApp. */
export async function linkDoReciboAcao(vendaId: string): Promise<{ link?: string; whatsapp?: string; erro?: string }> {
  const s = await exigirPermissaoConsulta('venda.ver');
  try {
    const h = await headers();
    const origem = origemDoApp(process.env, h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
    const r = await comEmpresa(contexto(s), async (tx) => {
      const recibo = await reciboDaVenda(tx, String(vendaId));
      if (!recibo) throw new ErroDominio('VENDA_NAO_ENCONTRADA', 'Venda não encontrada.');
      const [c] = await tx<{ whatsapp: string | null }[]>`
        select c.whatsapp from venda v left join pessoa c on c.empresa_id = v.empresa_id and c.id = v.cliente_id where v.id = ${String(vendaId)}`;
      return { recibo, token: await tokenDoRecibo(tx, String(vendaId)), whatsappCliente: c?.whatsapp ?? null };
    });
    const link = `${origem}/r/${r.token}`;
    const texto = mensagemRecibo({ loja: r.recibo.loja.nome, numero: r.recibo.numero, total: r.recibo.total, cliente: r.recibo.cliente }, link);
    return { link, whatsapp: linkWhatsapp(r.whatsappCliente, texto) };
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

export interface EstadoConfigRecibo { ok?: string; erro?: string }

export async function salvarConfigReciboAcao(_a: EstadoConfigRecibo, form: FormData): Promise<EstadoConfigRecibo> {
  const s = await exigirPermissao('config.loja');
  try {
    const endereco = String(form.get('endereco') ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || null;
    const zap = String(form.get('whatsapp') ?? '').trim();
    const whatsapp = zap ? lerWhatsapp(zap) : null;
    const termoTexto = String(form.get('termo') ?? '').replace(/\r\n/g, '\n').trim();
    if (termoTexto.length > 4000) throw new ErroDominio('TERMO_GRANDE', 'O termo passa de 4.000 caracteres. Resuma o texto.');
    await comEmpresa(contexto(s), (tx) => salvarConfigRecibo(tx, { endereco, whatsapp, termo: termoTexto || null }, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/configuracoes');
  return { ok: 'Recibo e termo salvos.' };
}
