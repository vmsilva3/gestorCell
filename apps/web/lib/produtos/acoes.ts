'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ErroDominio, lerContagem, lerQuantidade, lerReais, type Permissao } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa, ErroBancoInesperado, type Transacao } from '@/lib/db/index.ts';
import { opcoesAtivas } from '@/lib/listas/dados.ts';
import { montarMotivoBaixa } from '@/lib/aparelho/regras.ts';
import { criarProduto, editarProduto, movimentar, type Quem } from './dados.ts';
import { validarProduto, type ErrosProduto } from './regras.ts';

export interface EstadoProduto {
  ok?: string;
  erro?: string;
  erros?: ErrosProduto & { quantidade?: string; custo?: string };
}

function tratar(e: unknown): EstadoProduto {
  if (e instanceof ErroDominio) return { erro: e.message };
  if (e instanceof ErroBancoInesperado) {
    console.error(e.cause);
    return { erro: e.message };
  }
  throw e;
}

function lerDadosProduto(form: FormData) {
  return validarProduto({
    nome: form.get('nome'), categoria: form.get('categoria'), grupo: form.get('grupo'), codigoBarras: form.get('codigoBarras'),
    preco: form.get('preco'), estoqueMinimo: form.get('estoqueMinimo'),
  });
}

function lerCusto(texto: unknown): number {
  const t = typeof texto === 'string' ? texto.trim() : '';
  if (!t) throw new ErroDominio('CUSTO_OBRIGATORIO', 'Informe o custo de cada unidade.');
  const v = lerReais(t);
  if (v < 0) throw new ErroDominio('CUSTO_INVALIDO', 'O custo não pode ser negativo.');
  return v;
}

export async function criarProdutoAcao(_a: EstadoProduto, form: FormData): Promise<EstadoProduto> {
  const s = await exigirPermissao('estoque.entrada');
  const { dados, erros } = lerDadosProduto(form);
  const extra: EstadoProduto['erros'] = {};
  let inicial: { quantidade: number; custo: number } | null = null;
  const qtdTexto = String(form.get('quantidade') ?? '').trim();
  if (qtdTexto && qtdTexto !== '0') {
    try {
      inicial = { quantidade: lerQuantidade(qtdTexto), custo: lerCusto(form.get('custo')) };
    } catch (e) {
      if (!(e instanceof ErroDominio)) throw e;
      if (e.codigo.startsWith('QUANTIDADE')) extra.quantidade = e.message;
      else extra.custo = e.message;
    }
  }
  if (Object.keys(erros).length + Object.keys(extra).length > 0) return { erros: { ...erros, ...extra } };
  let id: string;
  try {
    id = await comEmpresa(contexto(s), (tx) => criarProduto(tx, dados, inicial, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  redirect(`/estoque/produtos/${id}`);
}

async function executar(permissao: Permissao, form: FormData, fn: (tx: Transacao, id: string, q: Quem) => Promise<string>): Promise<EstadoProduto> {
  const s = await exigirPermissao(permissao);
  const id = String(form.get('id') ?? '');
  let ok: string;
  try {
    ok = await comEmpresa(contexto(s), (tx) => fn(tx, id, { empresaId: s.empresaId, usuarioId: s.usuarioId }));
  } catch (e) {
    return tratar(e);
  }
  revalidatePath(`/estoque/produtos/${id}`);
  return { ok };
}

export async function editarProdutoAcao(_a: EstadoProduto, form: FormData): Promise<EstadoProduto> {
  const { dados, erros } = lerDadosProduto(form);
  if (Object.keys(erros).length > 0) return { erros };
  return executar('estoque.editar', form, async (tx, id, q) => {
    await editarProduto(tx, id, { ...dados, ativo: form.get('ativo') !== 'nao' }, q);
    return 'Produto salvo.';
  });
}

export async function entradaProdutoAcao(_a: EstadoProduto, form: FormData): Promise<EstadoProduto> {
  return executar('estoque.entrada', form, async (tx, id, q) => {
    const quantidade = lerQuantidade(form.get('quantidade'));
    await movimentar(tx, id, { tipo: 'entrada', quantidade, custoUnitario: lerCusto(form.get('custo')), motivo: null }, q);
    return `Entrada de ${quantidade} registrada.`;
  });
}

export async function ajusteProdutoAcao(_a: EstadoProduto, form: FormData): Promise<EstadoProduto> {
  return executar('estoque.editar', form, async (tx, id, q) => {
    const contagem = lerContagem(form.get('contagem'));
    const delta = await movimentar(tx, id, { tipo: 'ajuste', quantidade: contagem, custoUnitario: null, motivo: 'Contagem' }, q);
    return delta === 0 ? 'A contagem já batia com o sistema.' : `Saldo ajustado para ${contagem} (${delta > 0 ? '+' : ''}${delta}).`;
  });
}

export async function baixaProdutoAcao(_a: EstadoProduto, form: FormData): Promise<EstadoProduto> {
  return executar('estoque.baixa', form, async (tx, id, q) => {
    const quantidade = lerQuantidade(form.get('quantidade'));
    const motivo = montarMotivoBaixa(form.get('motivo'), form.get('observacao'), await opcoesAtivas(tx, 'motivo_baixa'));
    await movimentar(tx, id, { tipo: 'baixa', quantidade, custoUnitario: null, motivo }, q);
    return `Baixa de ${quantidade} registrada.`;
  });
}
