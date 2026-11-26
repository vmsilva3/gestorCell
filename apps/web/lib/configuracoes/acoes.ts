'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { definirNumeracao, salvarDadosLoja } from './dados.ts';
import { lerNumeracao, validarDadosLoja } from './regras.ts';

export interface EstadoConfig {
  ok?: string;
  erro?: string;
  erros?: Partial<Record<'nome' | 'cnpj', string>>;
}

function tratar(e: unknown): EstadoConfig {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  throw e;
}

export async function salvarDadosLojaAcao(_a: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const s = await exigirPermissao('config.loja');
  const { dados, erros } = validarDadosLoja({ nome: form.get('nome'), cnpj: form.get('cnpj') });
  if (Object.keys(erros).length > 0) return { erros };
  try {
    await comEmpresa(contexto(s), (tx) => salvarDadosLoja(tx, dados, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/', 'layout');
  return { ok: 'Dados da loja salvos.' };
}

export async function definirNumeracaoAcao(_a: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const s = await exigirPermissao('config.loja');
  const r = lerNumeracao(form.get('chave'), form.get('inicio'));
  if ('erro' in r) return { erro: r.erro };
  try {
    await comEmpresa(contexto(s), (tx) => definirNumeracao(tx, r.chave, r.inicio, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath('/configuracoes');
  return { ok: `A próxima será a nº ${r.inicio.toLocaleString('pt-BR')}.` };
}
