// Regras do cadastro de produtos (acessórios e peças). Puras.
import { CATEGORIAS_PRODUTO, ErroDominio, lerCodigoBarras, lerReais, type CategoriaProduto } from '@gestorcell/core';

export interface DadosProduto {
  nome: string;
  categoria: CategoriaProduto;
  codigoBarras: string | null;
  preco: number | null;
  estoqueMinimo: number;
}

export type ErrosProduto = Partial<Record<'nome' | 'categoria' | 'codigoBarras' | 'preco' | 'estoqueMinimo', string>>;

function erroDe(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    if (e instanceof ErroDominio) return e.message;
    throw e;
  }
}

export function validarProduto(e: { nome: unknown; categoria: unknown; codigoBarras: unknown; preco: unknown; estoqueMinimo: unknown }): {
  dados: DadosProduto; erros: ErrosProduto;
} {
  const erros: ErrosProduto = {};
  const nome = typeof e.nome === 'string' ? e.nome.replace(/\s+/g, ' ').trim() : '';
  if (!nome) erros.nome = 'Informe o nome do produto.';
  else if (nome.length > 120) erros.nome = 'Use no máximo 120 caracteres.';
  const categoria = (CATEGORIAS_PRODUTO as readonly string[]).includes(String(e.categoria)) ? (e.categoria as CategoriaProduto) : 'acessorio';

  let codigoBarras: string | null = null;
  const erroCodigo = erroDe(() => { codigoBarras = lerCodigoBarras(e.codigoBarras); });
  if (erroCodigo) erros.codigoBarras = erroCodigo;

  let preco: number | null = null;
  const precoTexto = typeof e.preco === 'string' ? e.preco.trim() : '';
  if (precoTexto) {
    const erroPreco = erroDe(() => { preco = lerReais(precoTexto); });
    if (erroPreco) erros.preco = erroPreco;
    else if ((preco ?? 0) < 0) erros.preco = 'O preço não pode ser negativo.';
  }

  const minTexto = typeof e.estoqueMinimo === 'string' ? e.estoqueMinimo.trim() : '';
  let estoqueMinimo = 0;
  if (minTexto) {
    if (/^\d{1,5}$/.test(minTexto)) estoqueMinimo = Number(minTexto);
    else erros.estoqueMinimo = 'Informe um número inteiro de 0 a 99.999.';
  }
  return { dados: { nome, categoria, codigoBarras, preco, estoqueMinimo }, erros };
}
