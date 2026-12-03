import { type Centavos, garantirCentavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/**
 * Produtos controlados por quantidade (sem IMEI): acessórios, peças da
 * assistência e qualquer outro produto que a loja venda (caixa de som,
 * bicicleta sem número de série…). A categoria da própria loja fica à parte
 * (produto.grupo, sugerida pela lista "Categorias de produto").
 */
export const CATEGORIAS_PRODUTO = ['acessorio', 'peca', 'outro'] as const;
export type CategoriaProduto = (typeof CATEGORIAS_PRODUTO)[number];
export const ROTULO_CATEGORIA: Readonly<Record<CategoriaProduto, string>> = { acessorio: 'Acessório', peca: 'Peça', outro: 'Outro produto' };

export const TIPOS_MOVIMENTO_PRODUTO = ['entrada', 'ajuste', 'baixa', 'venda'] as const;
export type TipoMovimentoProduto = (typeof TIPOS_MOVIMENTO_PRODUTO)[number];
export const ROTULO_MOVIMENTO: Readonly<Record<TipoMovimentoProduto, string>> = {
  entrada: 'Entrada', ajuste: 'Ajuste de contagem', baixa: 'Baixa', venda: 'Venda',
};

/**
 * Custo médio ponderado depois de uma entrada, arredondado ao centavo
 * (metade para cima). O banco calcula igual no gatilho da migração 0011.
 * Sem saldo (ou saldo negativo por ajuste antigo), vale o custo da entrada.
 */
export function custoMedioPonderado(saldo: number, custoAtual: Centavos, quantidade: number, custoEntrada: Centavos): Centavos {
  garantirCentavos(custoAtual, 'custo atual');
  garantirCentavos(custoEntrada, 'custo da entrada');
  if (!Number.isSafeInteger(quantidade) || quantidade <= 0) {
    throw new ErroDominio('QUANTIDADE_INVALIDA', 'A quantidade da entrada precisa ser um número inteiro maior que zero.');
  }
  if (saldo <= 0) return custoEntrada;
  return Math.round((saldo * custoAtual + quantidade * custoEntrada) / (saldo + quantidade));
}

/** Quantidade digitada: inteiro de 1 a 99.999. */
export function lerQuantidade(texto: unknown): number {
  const t = typeof texto === 'string' ? texto.trim() : typeof texto === 'number' ? String(texto) : '';
  if (!/^\d{1,5}$/.test(t) || Number(t) < 1) {
    throw new ErroDominio('QUANTIDADE_INVALIDA', 'Informe uma quantidade inteira de 1 a 99.999.');
  }
  return Number(t);
}

/** Contagem do ajuste: inteiro de 0 a 99.999 (zero zera o saldo). */
export function lerContagem(texto: unknown): number {
  const t = typeof texto === 'string' ? texto.trim() : '';
  if (!/^\d{1,5}$/.test(t)) throw new ErroDominio('CONTAGEM_INVALIDA', 'Informe quantos itens há de fato, de 0 a 99.999.');
  return Number(t);
}

/** Código de barras (EAN/GTIN ou código da loja): números e letras, 4 a 32. */
export function lerCodigoBarras(texto: unknown): string | null {
  const t = typeof texto === 'string' ? texto.replace(/\s/g, '').toUpperCase() : '';
  if (!t) return null;
  if (!/^[0-9A-Z.-]{4,32}$/.test(t)) {
    throw new ErroDominio('CODIGO_INVALIDO', 'O código de barras tem de 4 a 32 números ou letras.');
  }
  return t;
}

/** Situação do saldo para alertas: zerado, abaixo do mínimo ou normal. */
export function situacaoSaldo(saldo: number, minimo: number): 'zerado' | 'abaixo' | 'ok' {
  if (saldo <= 0) return 'zerado';
  if (minimo > 0 && saldo < minimo) return 'abaixo';
  return 'ok';
}
