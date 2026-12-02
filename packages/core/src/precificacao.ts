import { type Centavos, type PontosBase, BPS_100, garantirCentavos, garantirPontosBase } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/**
 * Margem sobre o preço de venda (não sobre o custo), que é como o lojista lê:
 * vendeu por 1.000 com custo 800, margem de 20%.
 * Devolve pontos-base arredondados; preço zero dá margem zero.
 */
export function margemBps(preco: Centavos, custo: Centavos): number {
  garantirCentavos(preco, 'preço');
  garantirCentavos(custo, 'custo');
  if (preco <= 0) return 0;
  return Math.round(((preco - custo) * BPS_100) / preco);
}

/**
 * Markup: lucro sobre o custo (comprou por 800, vende por 1.000: markup de
 * 25%). Em pontos-base arredondados; sem custo, não há markup (null).
 */
export function markupBps(preco: Centavos, custo: Centavos): number | null {
  garantirCentavos(preco, 'preço');
  garantirCentavos(custo, 'custo');
  if (custo <= 0) return null;
  return Math.round(((preco - custo) * BPS_100) / custo);
}

/**
 * Preço sugerido para atingir uma margem-alvo, arredondado PARA CIMA no
 * múltiplo informado (ex.: 1000 = de R$ 10 em R$ 10), para nunca ficar abaixo
 * da margem.
 */
export function precoSugerido(custo: Centavos, margemAlvo: PontosBase, arredondarPara: Centavos = 1000): Centavos {
  garantirCentavos(custo, 'custo');
  garantirPontosBase(margemAlvo, 'margem-alvo');
  if (custo < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O custo não pode ser negativo.');
  if (!Number.isSafeInteger(arredondarPara) || arredondarPara < 1) {
    throw new ErroDominio('ARREDONDAMENTO_INVALIDO', 'O arredondamento precisa ser de pelo menos 1 centavo.');
  }
  const minimo = Math.ceil((custo * BPS_100) / (BPS_100 - margemAlvo));
  return Math.ceil(minimo / arredondarPara) * arredondarPara;
}

export interface ResultadoVenda {
  lucro: Centavos;
  margem: number;
}

/** Lucro real de um item: preço − custo total − taxa da maquininha rateada. */
export function lucroDoItem(preco: Centavos, custoTotal: Centavos, taxaRateada: Centavos): ResultadoVenda {
  const lucro = garantirCentavos(preco) - garantirCentavos(custoTotal) - garantirCentavos(taxaRateada);
  return { lucro, margem: margemBps(preco, custoTotal + taxaRateada) };
}
