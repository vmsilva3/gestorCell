// Compra de aparelho usado de um cliente, pela Entrada (fora de uma venda).
// A loja paga pelo caixa aberto (dinheiro ou Pix), confere cada aparelho com o
// mesmo checklist da troca e o cliente assina o termo de compra.
import { type Centavos, formatarReais, garantirCentavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import type { ItemChecklist } from './checklist.ts';
import { obrigatorioFaltando, type Checklist } from './troca.ts';

/** Como a loja paga quem vende o aparelho: só o que sai do caixa na hora. */
export const FORMAS_COMPRA = ['dinheiro', 'pix'] as const;
export type FormaCompra = (typeof FORMAS_COMPRA)[number];

/** Confere a compra: valor maior que zero e, em cada aparelho, a conta (iCloud/Google) desvinculada. */
export function conferirCompraCliente(c: { total: Centavos; checklists: readonly Checklist[]; itens: readonly ItemChecklist[] }): void {
  garantirCentavos(c.total, 'valor da compra');
  if (c.total <= 0) throw new ErroDominio('COMPRA_SEM_VALOR', 'Informe quanto a loja paga pelo aparelho.');
  c.checklists.forEach((ch, n) => {
    const falta = obrigatorioFaltando(ch, c.itens);
    if (falta) {
      const qual = c.checklists.length > 1 ? ` (aparelho ${n + 1})` : '';
      throw new ErroDominio('COMPRA_BLOQUEADA', `Sem "${falta.rotulo}"${qual} a loja não compra o aparelho: peça ao cliente para resolver antes.`);
    }
  });
}

export interface AparelhoDoTermo {
  aparelho: string;
  identificacao: string;
  /** Itens do checklist marcados com problema na avaliação. */
  problemas?: readonly string[];
}

/** Termo da compra, assinado pelo cliente. Uma frase por parágrafo; plural quando há mais de um aparelho. */
export function termoDaCompra(d: { loja: string; cliente: string; documento: string; aparelhos: readonly AparelhoDoTermo[]; valor: Centavos; forma: FormaCompra }): string[] {
  const um = d.aparelhos.length === 1;
  const lista = d.aparelhos.map((a) => `${a.aparelho} (${a.identificacao})`).join('; ');
  const comProblema = d.aparelhos.filter((a) => a.problemas && a.problemas.length > 0);
  const avaliacao = comProblema.length === 0
    ? `Na avaliação, ${um ? 'o aparelho foi conferido' : 'os aparelhos foram conferidos'} sem problemas apontados.`
    : `Na avaliação, foram apontados: ${comProblema.map((a) => `${um ? '' : `${a.aparelho}: `}${a.problemas!.join('; ')}`).join(' · ')}.`;
  return [
    `Eu, ${d.cliente}, CPF ${d.documento}, vendo à ${d.loja} ${um ? 'o aparelho' : 'os aparelhos'} ${lista}, pelo valor total de ${formatarReais(d.valor)}, recebido ${d.forma === 'pix' ? 'por Pix' : 'em dinheiro'}.`,
    avaliacao,
    `Declaro que ${um ? 'o aparelho é meu, foi adquirido' : 'os aparelhos são meus, foram adquiridos'} de forma lícita, não ${um ? 'é produto' : 'são produto'} de roubo, furto ou fraude, não ${um ? 'tem' : 'têm'} restrição de operadora (bloqueio por IMEI) nem financiamento em aberto, e ${um ? 'está desvinculado' : 'estão desvinculados'} de qualquer conta (iCloud ou Google).`,
    `Respondo civil e criminalmente pela origem ${um ? 'do aparelho' : 'dos aparelhos'}. Se ${um ? 'ele for bloqueado ou reclamado' : 'algum for bloqueado ou reclamado'} por outra pessoa por causa anterior a esta venda, devolvo à loja o valor recebido.`,
  ];
}

/**
 * Por que a compra não pode ser desfeita (null = pode). Só enquanto o caixa
 * em que ela foi paga continua aberto e todos os aparelhos seguem parados no
 * estoque (em revisão ou disponíveis): o dinheiro volta ao caixa e eles saem.
 */
export function motivoNaoDesfazCompra(c: { desfeita: boolean; caixaAberto: boolean; status: readonly string[] }): string | null {
  if (c.desfeita) return 'Esta compra já foi desfeita.';
  if (!c.caixaAberto) return 'O caixa em que a compra foi paga já foi fechado: acerte com uma baixa do aparelho e um suprimento no caixa.';
  if (c.status.some((s) => s !== 'em_revisao' && s !== 'disponivel')) {
    return 'Algum aparelho desta compra já foi vendido, reservado, mandado para conserto ou baixado.';
  }
  return null;
}
