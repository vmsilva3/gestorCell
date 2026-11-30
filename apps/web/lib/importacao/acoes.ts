'use server';

import { revalidatePath } from 'next/cache';
import { ErroDominio, hojeNoFuso } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado } from '@/lib/db/index.ts';
import { CAMPOS_PRODUTO, importarClientes, importarCrediario, importarProdutos, limparLinhasProdutos, limparMapa, salvarMapa } from './dados.ts';
import { conferirCrediario, limparLinhasCrediario } from './crediario.ts';
import { conferirClientes, limparLinhasClientes } from './clientes.ts';
import { conferirProdutos } from './produtos.ts';

/** Guarda o mapa de colunas e modelos da planilha de aparelhos para a próxima importação. */
export async function salvarMapaAparelhosAcao(mapa: unknown): Promise<{ ok: boolean }> {
  const s = await exigirPermissao('estoque.entrada');
  try {
    await comEmpresa(contexto(s), async (tx) => salvarMapa(tx, 'entrada_aparelhos', await limparMapa(tx, mapa), s.empresaId));
    return { ok: true };
  } catch (e) {
    // não guardar o mapa não impede a entrada: só não fica lembrado
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false }; }
    throw e;
  }
}

export type RespostaImportacaoProdutos =
  | { ok: true; criados: number; comEntrada: number; semMudanca: number }
  | { ok: false; erro?: string; problemas?: { origem: number; mensagem: string }[] };

/** Confere de novo no servidor e grava tudo numa transação: ou entram todas as linhas, ou nenhuma. */
export async function importarProdutosAcao(linhas: unknown, colunas: unknown): Promise<RespostaImportacaoProdutos> {
  const s = await exigirPermissao('estoque.entrada');
  const limpas = limparLinhasProdutos(linhas);
  if (limpas.length === 0) return { ok: false, erro: 'Nenhuma linha para importar.' };
  const { prontos, problemas } = conferirProdutos(limpas);
  if (problemas.length > 0) return { ok: false, problemas };
  try {
    const r = await comEmpresa(contexto(s), async (tx) => {
      const resumo = await importarProdutos(tx, prontos, { empresaId: s.empresaId, usuarioId: s.usuarioId });
      const mapa = await limparMapa(tx, { colunas, modelos: {} }, CAMPOS_PRODUTO);
      await salvarMapa(tx, 'produtos', mapa, s.empresaId);
      return resumo;
    });
    revalidatePath('/estoque/produtos');
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false, erro: e.message }; }
    throw e;
  }
}

export type RespostaImportacaoClientes =
  | { ok: true; criados: number; jaExistiam: number }
  | { ok: false; erro?: string; problemas?: { origem: number; mensagem: string }[] };

/** Clientes da planilha: confere de novo no servidor e grava numa transação. */
export async function importarClientesAcao(linhas: unknown): Promise<RespostaImportacaoClientes> {
  const s = await exigirPermissao('clientes.editar');
  const limpas = limparLinhasClientes(linhas);
  if (limpas.length === 0) return { ok: false, erro: 'Nenhuma linha para importar.' };
  const { prontos, problemas } = conferirClientes(limpas, hojeNoFuso());
  if (problemas.length > 0) return { ok: false, problemas };
  try {
    const r = await comEmpresa(contexto(s), (tx) => importarClientes(tx, prontos, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    revalidatePath('/clientes');
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false, erro: e.message }; }
    throw e;
  }
}

export type RespostaImportacaoCrediario =
  | { ok: true; parcelas: number; total: number; jaImportadas: number; clientesNovos: number; clientesExistentes: number }
  | { ok: false; erro?: string; problemas?: { origem: number; mensagem: string }[] };

/** Crediário em aberto da planilha: confere de novo no servidor e grava numa transação (todas ou nenhuma). */
export async function importarCrediarioAcao(linhas: unknown): Promise<RespostaImportacaoCrediario> {
  const s = await exigirPermissao('financeiro.editar');
  const limpas = limparLinhasCrediario(linhas);
  if (limpas.length === 0) return { ok: false, erro: 'Nenhuma linha para importar.' };
  const { prontos, problemas } = conferirCrediario(limpas, hojeNoFuso());
  if (problemas.length > 0) return { ok: false, problemas };
  try {
    const r = await comEmpresa(contexto(s), (tx) => importarCrediario(tx, prontos, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
    revalidatePath('/financeiro/crediario');
    revalidatePath('/clientes');
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    if (e instanceof ErroBancoInesperado) { console.error(e.cause); return { ok: false, erro: e.message }; }
    throw e;
  }
}
