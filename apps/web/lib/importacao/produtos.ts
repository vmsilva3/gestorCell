// Planilha de acessórios e peças → produtos novos ou entrada nos que já
// existem. Puro: a mesma regra roda na prévia (navegador) e no servidor,
// que confere de novo antes de gravar.
import { ErroDominio, lerQuantidade, lerReais, type CategoriaProduto } from '@gestorcell/core';
import { validarProduto, type DadosProduto } from '../produtos/regras.ts';
import {
  dinheiroDaPlanilha, mapaParaSalvar as mapaGenerico, normalizar, separarCabecalho as separarGenerico,
  sugerirColunas as sugerirGenerico, type Leitura, type Mapa, type Sinonimos,
} from './colunas.ts';
import type { Tabela } from './tabela.ts';

export const LIMITE_PRODUTOS = 1000;

export const CAMPOS_PRODUTO = ['nome', 'codigoBarras', 'categoria', 'quantidade', 'custo', 'preco', 'estoqueMinimo'] as const;
export type CampoProduto = (typeof CAMPOS_PRODUTO)[number];

export const ROTULO_CAMPO_PRODUTO: Readonly<Record<CampoProduto, string>> = {
  nome: 'Nome',
  codigoBarras: 'Código de barras',
  categoria: 'Categoria',
  quantidade: 'Quantidade',
  custo: 'Custo de cada unidade',
  preco: 'Preço de venda',
  estoqueMinimo: 'Estoque mínimo',
};

export type MapaColunasProduto = Mapa<CampoProduto>;

const SINONIMOS: Sinonimos<CampoProduto> = [
  ['codigoBarras', ['codigo de barras', 'cod barras', 'codigo barras', 'cod de barras', 'ean', 'ean13', 'gtin', 'barras', 'codigo', 'cod', 'sku', 'referencia', 'ref'], ['barras', 'ean', 'gtin']],
  ['estoqueMinimo', ['estoque minimo', 'minimo', 'min', 'qtd minima', 'quantidade minima'], ['minimo', 'minima']],
  ['quantidade', ['quantidade', 'qtd', 'qtde', 'qt', 'quant', 'estoque', 'saldo', 'unidades', 'estoque atual'], ['quantidade', 'qtd', 'qtde']],
  ['custo', ['custo', 'preco custo', 'preco de custo', 'valor custo', 'custo unitario', 'compra', 'valor compra', 'preco compra'], ['custo', 'compra']],
  ['preco', ['preco', 'preco venda', 'preco de venda', 'venda', 'valor venda', 'valor', 'valor de venda'], ['venda', 'preco']],
  ['categoria', ['categoria', 'tipo', 'grupo', 'departamento'], ['categoria']],
  ['nome', ['nome', 'produto', 'descricao', 'item', 'nome do produto', 'descricao do produto'], ['descricao', 'produto', 'nome']],
];

export function separarCabecalhoProdutos(t: Tabela): Leitura {
  return separarGenerico(t, SINONIMOS);
}

export function sugerirColunasProdutos(l: Leitura, salvo: Partial<Record<CampoProduto, string>> | null): MapaColunasProduto {
  return sugerirGenerico(l, CAMPOS_PRODUTO, SINONIMOS, salvo).mapa;
}

export function mapaParaSalvarProdutos(l: Leitura, mapa: MapaColunasProduto): Partial<Record<CampoProduto, string>> {
  return mapaGenerico(l, CAMPOS_PRODUTO, mapa);
}

/** Uma linha como saiu da planilha (textos), que vai da prévia ao servidor. */
export interface LinhaProdutoPlanilha {
  origem: number;
  nome: string;
  codigoBarras: string;
  categoria: string;
  quantidade: string;
  custo: string;
  preco: string;
  estoqueMinimo: string;
}

export interface ProdutoPronto {
  origem: number;
  dados: DadosProduto;
  /** Quantidade e custo da entrada; null quando a linha não traz quantidade. */
  entrada: { quantidade: number; custo: number } | null;
}

export interface ProblemaProduto { origem: number; mensagem: string }

function categoriaDe(t: string): CategoriaProduto {
  const n = normalizar(t);
  return /\b(peca|pecas|reposicao|parts?)\b/.test(n) ? 'peca' : 'acessorio';
}

/** Número inteiro da planilha ("10", "10,0", "10.00"). */
function inteiroDe(t: string): string {
  const s = t.replace(/\s/g, '');
  const m = /^(\d+)(?:[.,]0+)?$/.exec(s);
  return m ? m[1]! : s;
}

/** Confere uma linha. Usada na prévia e de novo no servidor. */
export function validarLinhaProduto(l: LinhaProdutoPlanilha): { pronto: ProdutoPronto } | { problema: ProblemaProduto } {
  const falha = (mensagem: string) => ({ problema: { origem: l.origem, mensagem } });
  const { dados, erros } = validarProduto({
    nome: l.nome, categoria: categoriaDe(l.categoria), codigoBarras: l.codigoBarras,
    preco: dinheiroDaPlanilha(l.preco), estoqueMinimo: inteiroDe(l.estoqueMinimo),
  });
  const primeiro = Object.values(erros)[0];
  if (primeiro) return falha(primeiro);

  const qtdTexto = inteiroDe(l.quantidade);
  if (!qtdTexto || qtdTexto === '0') return { pronto: { origem: l.origem, dados, entrada: null } };
  let quantidade: number;
  let custo: number;
  try {
    quantidade = lerQuantidade(qtdTexto);
  } catch (e) {
    if (e instanceof ErroDominio) return falha(e.message);
    throw e;
  }
  const custoTexto = dinheiroDaPlanilha(l.custo);
  if (!custoTexto) return falha('Com quantidade, informe o custo de cada unidade.');
  try {
    custo = lerReais(custoTexto);
  } catch (e) {
    if (e instanceof ErroDominio) return falha(e.message);
    throw e;
  }
  if (custo < 0) return falha('O custo não pode ser negativo.');
  return { pronto: { origem: l.origem, dados, entrada: { quantidade, custo } } };
}

export interface ResultadoProdutos {
  linhas: LinhaProdutoPlanilha[];
  prontos: ProdutoPronto[];
  problemas: ProblemaProduto[];
  cortadas: number;
}

/** Tabela + mapa → linhas conferidas. Código ou nome repetido na planilha é problema (não se soma sem a pessoa ver). */
export function montarProdutos(l: Leitura, mapa: MapaColunasProduto): ResultadoProdutos {
  const cel = (d: string[], c: CampoProduto) => (mapa[c] === null ? '' : (d[mapa[c]!] ?? '').trim());
  const linhas: LinhaProdutoPlanilha[] = [];
  let cortadas = 0;
  l.dados.forEach((d, n) => {
    const linha: LinhaProdutoPlanilha = {
      origem: l.linhaCabecalho + 2 + n,
      nome: cel(d, 'nome'), codigoBarras: cel(d, 'codigoBarras'), categoria: cel(d, 'categoria'),
      quantidade: cel(d, 'quantidade'), custo: cel(d, 'custo'), preco: cel(d, 'preco'), estoqueMinimo: cel(d, 'estoqueMinimo'),
    };
    if (!linha.nome && !linha.codigoBarras) return; // linha de total ou em branco nos campos que importam
    if (linhas.length >= LIMITE_PRODUTOS) { cortadas++; return; }
    linhas.push(linha);
  });
  return { ...conferirProdutos(linhas), linhas, cortadas };
}

/** Confere uma lista de linhas (a prévia e o servidor chamam a mesma). */
export function conferirProdutos(linhas: LinhaProdutoPlanilha[]): { prontos: ProdutoPronto[]; problemas: ProblemaProduto[] } {
  const prontos: ProdutoPronto[] = [];
  const problemas: ProblemaProduto[] = [];
  const codigos = new Map<string, number>();
  const nomes = new Map<string, number>();
  for (const l of linhas) {
    const r = validarLinhaProduto(l);
    if ('problema' in r) { problemas.push(r.problema); continue; }
    const { dados } = r.pronto;
    const chaveNome = normalizar(dados.nome);
    const outraCodigo = dados.codigoBarras ? codigos.get(dados.codigoBarras) : undefined;
    const outraNome = !dados.codigoBarras ? nomes.get(chaveNome) : undefined;
    if (outraCodigo !== undefined) { problemas.push({ origem: l.origem, mensagem: `Código repetido na planilha (linha ${outraCodigo}).` }); continue; }
    if (outraNome !== undefined) { problemas.push({ origem: l.origem, mensagem: `Produto repetido na planilha (linha ${outraNome}).` }); continue; }
    if (dados.codigoBarras) codigos.set(dados.codigoBarras, l.origem);
    else nomes.set(chaveNome, l.origem);
    prontos.push(r.pronto);
  }
  return { prontos, problemas };
}
