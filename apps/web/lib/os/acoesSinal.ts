'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio, lerChavePix, lerPercentual, lerReais } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { devolverSinal, registrarSinal, salvarConfigPix } from './sinal.ts';

export interface EstadoSinal { ok?: string; erro?: string }

function mensagem(e: unknown): string {
  if (e instanceof ErroDominio) return e.message;
  if (e instanceof ErroBancoInesperado) { console.error(e.cause); return e.message; }
  throw e;
}
const txt = (f: FormData, k: string) => String(f.get(k) ?? '');

export async function salvarConfigPixAcao(_a: EstadoSinal, f: FormData): Promise<EstadoSinal> {
  const s = await exigirPermissao('config.loja');
  try {
    const chaveTexto = txt(f, 'pixChave').trim();
    const sinalTexto = txt(f, 'sinal').trim();
    const sinalBps = sinalTexto ? lerPercentual(sinalTexto, 'sinal') : 0;
    const chave = chaveTexto ? lerChavePix(chaveTexto) : null;
    if (sinalBps > 0 && !chave) throw new ErroDominio('PIX_CHAVE_VAZIA', 'Para pedir sinal pelo link, informe a chave Pix da loja.');
    const nome = txt(f, 'pixNome').replace(/\s+/g, ' ').trim().slice(0, 25) || null;
    const cidade = txt(f, 'pixCidade').replace(/\s+/g, ' ').trim().slice(0, 15) || null;
    await comEmpresa(contexto(s), (tx) => salvarConfigPix(tx, { chave, nome, cidade, sinalBps }, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidatePath('/configuracoes');
  return { ok: 'Pix e sinal salvos.' };
}

function revalidar(id: string) {
  revalidatePath(`/assistencia/${id}`);
  revalidatePath('/caixa');
}

export async function registrarSinalAcao(_a: EstadoSinal, f: FormData): Promise<EstadoSinal> {
  // o sinal é dinheiro no caixa: além de mexer na OS, precisa poder vender
  const s = await exigirPermissao('venda.criar');
  await exigirPermissao('os.criar');
  const id = txt(f, 'osId');
  try {
    const forma = txt(f, 'forma') === 'dinheiro' ? 'dinheiro' : 'pix';
    const valor = lerReais(txt(f, 'valor'));
    await comEmpresa(contexto(s), (tx) => registrarSinal(tx, id, valor, forma));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidar(id);
  return { ok: 'Sinal registrado no caixa.' };
}

export async function devolverSinalAcao(_a: EstadoSinal, f: FormData): Promise<EstadoSinal> {
  // o sinal é dinheiro no caixa: além de mexer na OS, precisa poder vender
  const s = await exigirPermissao('venda.criar');
  await exigirPermissao('os.criar');
  const id = txt(f, 'osId');
  try {
    await comEmpresa(contexto(s), (tx) => devolverSinal(tx, id, txt(f, 'motivo')));
  } catch (e) {
    return { erro: mensagem(e) };
  }
  revalidar(id);
  return { ok: 'Sinal devolvido (estorno no caixa).' };
}
