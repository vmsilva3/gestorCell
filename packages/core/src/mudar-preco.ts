import { type Centavos, type PontosBase, formatarReais, garantirCentavos, garantirPontosBase, percentualDe } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/** Mudança de preço aplicada a vários aparelhos de uma vez. */
export type MudancaPreco =
  | { tipo: 'baixar' | 'aumentar'; unidade: 'reais'; valor: Centavos }
  | { tipo: 'baixar' | 'aumentar'; unidade: 'percentual'; valor: PontosBase }
  | { tipo: 'fixo'; valor: Centavos };

/** Quantos aparelhos mudam de preço numa vez só. */
export const MAX_MUDAR_PRECOS = 500;

/** Confere a mudança antes de aplicar, também a que chega do navegador. */
export function garantirMudancaPreco(m: MudancaPreco): MudancaPreco {
  if (m.tipo !== 'fixo' && m.unidade === 'percentual') garantirPontosBase(m.valor, 'porcentagem');
  else garantirCentavos(m.valor, m.tipo === 'fixo' ? 'preço' : 'valor');
  if (m.valor <= 0) throw new ErroDominio('MUDANCA_VAZIA', m.tipo === 'fixo' ? 'Informe o preço novo, maior que zero.' : 'Informe quanto mudar, maior que zero.');
  return m;
}

/**
 * Preço novo de um aparelho. Null quando ele não tem preço e a mudança é
 * sobre o preço atual (fica de fora). Em porcentagem, arredonda para o real
 * inteiro. O resultado pode dar zero ou menos: quem grava usa `precoMudado`.
 */
export function calcularPrecoNovo(atual: Centavos | null, m: MudancaPreco): Centavos | null {
  garantirMudancaPreco(m);
  if (m.tipo === 'fixo') return m.valor;
  if (atual === null) return null;
  garantirCentavos(atual, 'preço');
  const sinal = m.tipo === 'baixar' ? -1 : 1;
  if (m.unidade === 'reais') return garantirCentavos(atual + sinal * m.valor, 'preço');
  return Math.round((atual + sinal * percentualDe(atual, m.valor)) / 100) * 100;
}

/** O preço que vai para o banco: recusa aparelho sem preço e resultado zerado ou negativo. */
export function precoMudado(atual: Centavos | null, m: MudancaPreco): Centavos {
  const novo = calcularPrecoNovo(atual, m);
  if (novo === null) throw new ErroDominio('SEM_PRECO', 'Aparelho sem preço só aceita preço fixo.');
  if (novo <= 0) throw new ErroDominio('PRECO_INVALIDO', `O preço novo ficaria em ${formatarReais(novo)}. Ele precisa ser maior que zero.`);
  return novo;
}
