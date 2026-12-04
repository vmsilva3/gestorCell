import { type Centavos, formatarReais, garantirCentavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import type { ItemChecklist } from './checklist.ts';
import type { MargensAlvo } from './margem-alvo.ts';
import { precoSugerido } from './precificacao.ts';

/**
 * Checklist do aparelho que entra na troca. `obrigatorio`: sem isso a loja
 * não aceita (aparelho com conta vinculada fica bloqueado e não revende).
 */
export const CHECKLIST_TROCA = [
  { chave: 'conta', rotulo: 'iCloud ou conta Google desvinculada', obrigatorio: true },
  { chave: 'liga', rotulo: 'Liga e funciona normalmente', obrigatorio: false },
  { chave: 'tela', rotulo: 'Tela sem trincas, manchas ou toque falhando', obrigatorio: false },
  { chave: 'biometria', rotulo: 'Face ID ou digital funcionando', obrigatorio: false },
  { chave: 'cameras', rotulo: 'Câmeras frontal e traseira', obrigatorio: false },
  { chave: 'audio', rotulo: 'Alto-falante e microfone', obrigatorio: false },
  { chave: 'botoes', rotulo: 'Botões e conector de carga', obrigatorio: false },
  { chave: 'sinal', rotulo: 'Sinal de operadora e Wi-Fi', obrigatorio: false },
] as const;

/** Item do checklist → ok (true) ou com problema (false). Chaves: as do checklist da loja. */
export type Checklist = Record<string, boolean>;

/** Lê o checklist que veio da tela, só com os itens ativos da loja: item que não veio conta como "com problema". */
export function lerChecklist(bruto: unknown, itens: readonly Pick<ItemChecklist, 'chave'>[]): Checklist {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  return Object.fromEntries(itens.map((i) => [i.chave, o[i.chave] === true]));
}

/**
 * Itens marcados com problema num registro salvo, para a ficha e o termo.
 * `itens` é o checklist da loja inteiro (também os desligados): só conta o
 * que foi conferido naquele registro.
 */
export function problemasDoChecklist(bruto: unknown, itens: readonly Pick<ItemChecklist, 'chave' | 'rotulo'>[]): string[] {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  return itens.filter((i) => Object.hasOwn(o, i.chave) && o[i.chave] !== true).map((i) => i.rotulo);
}

/** Primeiro item obrigatório que não está ok, ou null. */
export function obrigatorioFaltando(c: Checklist, itens: readonly ItemChecklist[]): ItemChecklist | null {
  return itens.find((i) => i.ativo && i.obrigatorio && c[i.chave] !== true) ?? null;
}

/** A loja só aceita na troca com os obrigatórios marcados e um valor maior que zero. */
export function conferirTroca(t: { valor: Centavos; checklist: Checklist; itens: readonly ItemChecklist[] }): void {
  garantirCentavos(t.valor, 'valor da troca');
  if (t.valor <= 0) throw new ErroDominio('TROCA_SEM_VALOR', 'Informe quanto a loja paga pelo aparelho da troca.');
  const falta = obrigatorioFaltando(t.checklist, t.itens);
  if (falta) throw new ErroDominio('TROCA_BLOQUEADA', `Sem "${falta.rotulo}" a loja não aceita o aparelho: peça ao cliente para resolver antes.`);
}

/** Termo de responsabilidade da troca, assinado pelo cliente junto com o recibo. */
export function termoDaTroca(d: { loja: string; cliente: string; documento: string | null; aparelho: string; identificacao: string; valor: Centavos }): string[] {
  return [
    `Eu, ${d.cliente}${d.documento ? `, CPF ${d.documento}` : ', CPF ____________________'}, entrego à ${d.loja} o aparelho ${d.aparelho} (${d.identificacao}) como parte do pagamento, pelo valor de ${formatarReais(d.valor)}.`,
    'Declaro que o aparelho é meu, foi adquirido de forma lícita, não é produto de roubo, furto ou fraude, não tem restrição de operadora (bloqueio por IMEI) nem financiamento em aberto, e que está desvinculado de qualquer conta (iCloud ou Google).',
    'Respondo civil e criminalmente pela origem do aparelho. Se ele for bloqueado ou reclamado por outra pessoa por causa anterior a esta troca, devolvo à loja o valor recebido.',
  ];
}

/**
 * Preço de venda sugerido para o aparelho que entra na troca: o valor pago é o
 * custo, e a margem-alvo da condição (seminovo ou usado, das Configurações)
 * dá o preço, arredondado para cima de R$ 10 em R$ 10 como na Entrada.
 */
export function precoDaTroca(valor: Centavos, condicao: 'seminovo' | 'usado', margens: Pick<MargensAlvo, 'seminovo' | 'usado'>): Centavos {
  garantirCentavos(valor, 'valor da troca');
  if (valor <= 0) throw new ErroDominio('TROCA_SEM_VALOR', 'Informe quanto a loja paga pelo aparelho da troca.');
  return precoSugerido(valor, margens[condicao]);
}
