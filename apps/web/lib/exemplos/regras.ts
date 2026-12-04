// Textos dos dados de exemplo (Início e Configurações), sem banco.
import type { SituacaoExemplos } from './dados.ts';

type Contagem = Pick<SituacaoExemplos, 'aparelhos' | 'produtos' | 'clientes'>;

export function totalExemplos(s: Contagem): number {
  return s.aparelhos + s.produtos + s.clientes;
}

/** "a, b e c" */
export function listaComE(itens: readonly string[]): string {
  if (itens.length <= 1) return itens[0] ?? '';
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

/** "4 aparelhos, 4 acessórios e 5 clientes de exemplo" (só o que tem). */
export function resumoExemplos(s: Contagem): string {
  const partes = [
    [s.aparelhos, 'aparelho', 'aparelhos'],
    [s.produtos, 'acessório', 'acessórios'],
    [s.clientes, 'cliente', 'clientes'],
  ] as const;
  const ditas = partes.filter(([n]) => n > 0).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`);
  return ditas.length === 0 ? 'Nenhum dado de exemplo' : `${listaComE(ditas)} de exemplo`;
}

/** Aviso antes de apagar: a venda de teste fica (venda só sai cancelando). null sem venda de teste. */
export function avisoVendasDeTeste(n: number): string | null {
  if (n <= 0) return null;
  const quais = n === 1 ? 'A venda de teste com item de exemplo continua' : `As ${n} vendas de teste com itens de exemplo continuam`;
  return `${quais} em Vendas, no caixa e nos relatórios depois de apagar. Para tirar, cancele em Vendas.`;
}
