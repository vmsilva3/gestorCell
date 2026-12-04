// Margens-alvo da loja (Configurações → Margens-alvo): quanto a loja quer
// ganhar sobre o preço de venda em cada categoria. Aparelho pela condição;
// produto pelo tipo. Usadas para sugerir o preço na entrada e para avisar,
// na ficha, quando o preço não chega lá. O banco guarda só o que a loja mudou.
import type { Centavos, PontosBase } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import { margemBps } from './precificacao.ts';

export const CATEGORIAS_MARGEM = ['lacrado', 'seminovo', 'usado', 'acessorio', 'peca', 'outro'] as const;
export type CategoriaMargem = (typeof CATEGORIAS_MARGEM)[number];
export type MargensAlvo = Record<CategoriaMargem, PontosBase>;

export const ROTULO_CATEGORIA_MARGEM: Record<CategoriaMargem, string> = {
  lacrado: 'Aparelho lacrado',
  seminovo: 'Aparelho seminovo',
  usado: 'Aparelho usado',
  acessorio: 'Acessórios',
  peca: 'Peças',
  outro: 'Outros produtos',
};

/** Padrão de mercado, decidido com o dono do produto (dez/2026). */
export const MARGENS_ALVO_PADRAO: MargensAlvo = {
  lacrado: 1200,
  seminovo: 2200,
  usado: 2500,
  acessorio: 8000,
  peca: 5000,
  outro: 4000,
};

/** A margem é sobre o preço: de 0 a 90% (acima disso o preço sugerido explode). */
export const MARGEM_ALVO_MAXIMA = 9000;

export function ehCategoriaMargem(x: unknown): x is CategoriaMargem {
  return typeof x === 'string' && (CATEGORIAS_MARGEM as readonly string[]).includes(x);
}

/** Margens da loja: o padrão com o que ela mudou por cima. */
export function montarMargensAlvo(linhas: readonly { categoria: string; margemBps: number }[]): MargensAlvo {
  const m = { ...MARGENS_ALVO_PADRAO };
  for (const l of linhas) if (ehCategoriaMargem(l.categoria)) m[l.categoria] = l.margemBps;
  return m;
}

export function conferirMargemAlvo(bps: number): PontosBase {
  if (!Number.isInteger(bps) || bps < 0 || bps > MARGEM_ALVO_MAXIMA) throw new ErroDominio('MARGEM_INVALIDA', 'A margem-alvo vai de 0 a 90%, como 22 ou 22,5.');
  return bps;
}

/**
 * Aviso da ficha: o preço não chega na margem-alvo. Sem preço não avisa
 * (ainda não foi precificado); sem custo também não (não dá para saber).
 */
export function abaixoDaMargemAlvo(preco: Centavos | null, custo: Centavos | null, alvo: PontosBase): boolean {
  if (preco === null || preco <= 0 || custo === null || custo <= 0) return false;
  return margemBps(preco, custo) < alvo;
}
