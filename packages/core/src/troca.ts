import { type Centavos, formatarReais, garantirCentavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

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

export type ChaveChecklist = (typeof CHECKLIST_TROCA)[number]['chave'];
export type Checklist = Record<ChaveChecklist, boolean>;

/** Lê o checklist que veio da tela: item que não veio conta como "com problema". */
export function lerChecklist(bruto: unknown): Checklist {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  return Object.fromEntries(CHECKLIST_TROCA.map((i) => [i.chave, o[i.chave] === true])) as Checklist;
}

/** Itens marcados com problema, para mostrar na ficha e no termo. */
export function problemasDoChecklist(c: Checklist): string[] {
  return CHECKLIST_TROCA.filter((i) => !c[i.chave]).map((i) => i.rotulo);
}

/** A loja só aceita na troca com o obrigatório marcado e um valor maior que zero. */
export function conferirTroca(t: { valor: Centavos; checklist: Checklist }): void {
  garantirCentavos(t.valor, 'valor da troca');
  if (t.valor <= 0) throw new ErroDominio('TROCA_SEM_VALOR', 'Informe quanto a loja paga pelo aparelho da troca.');
  for (const i of CHECKLIST_TROCA) {
    if (i.obrigatorio && !t.checklist[i.chave]) {
      throw new ErroDominio('TROCA_BLOQUEADA', `Sem "${i.rotulo}" a loja não aceita o aparelho: peça ao cliente para resolver antes.`);
    }
  }
}

/** Termo de responsabilidade da troca, assinado pelo cliente junto com o recibo. */
export function termoDaTroca(d: { loja: string; cliente: string; documento: string | null; aparelho: string; identificacao: string; valor: Centavos }): string[] {
  return [
    `Eu, ${d.cliente}${d.documento ? `, CPF ${d.documento}` : ', CPF ____________________'}, entrego à ${d.loja} o aparelho ${d.aparelho} (${d.identificacao}) como parte do pagamento, pelo valor de ${formatarReais(d.valor)}.`,
    'Declaro que o aparelho é meu, foi adquirido de forma lícita, não é produto de roubo, furto ou fraude, não tem restrição de operadora (bloqueio por IMEI) nem financiamento em aberto, e que está desvinculado de qualquer conta (iCloud ou Google).',
    'Respondo civil e criminalmente pela origem do aparelho. Se ele for bloqueado ou reclamado por outra pessoa por causa anterior a esta troca, devolvo à loja o valor recebido.',
  ];
}

/** Termo da compra de um aparelho usado de um cliente, pela Entrada (fora de uma venda). */
export function termoDaCompra(d: { loja: string; cliente: string; documento: string; aparelhos: readonly { aparelho: string; identificacao: string }[]; valor: Centavos; forma: 'dinheiro' | 'pix' }): string[] {
  const lista = d.aparelhos.map((a) => `${a.aparelho} (${a.identificacao})`).join('; ');
  const um = d.aparelhos.length === 1;
  return [
    `Eu, ${d.cliente}, CPF ${d.documento}, vendo à ${d.loja} ${um ? 'o aparelho' : 'os aparelhos'} ${lista}, pelo valor total de ${formatarReais(d.valor)}, recebido ${d.forma === 'pix' ? 'por Pix' : 'em dinheiro'}.`,
    `Declaro que ${um ? 'o aparelho é meu, foi adquirido' : 'os aparelhos são meus, foram adquiridos'} de forma lícita, não ${um ? 'é produto' : 'são produto'} de roubo, furto ou fraude, não ${um ? 'tem' : 'têm'} restrição de operadora (bloqueio por IMEI) nem financiamento em aberto, e ${um ? 'está desvinculado' : 'estão desvinculados'} de qualquer conta (iCloud ou Google).`,
    `Respondo civil e criminalmente pela origem ${um ? 'do aparelho' : 'dos aparelhos'}. Se ${um ? 'ele for bloqueado ou reclamado' : 'algum for bloqueado ou reclamado'} por outra pessoa por causa anterior a esta venda, devolvo à loja o valor recebido.`,
  ];
}
