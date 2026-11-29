import { ErroDominio } from './erros.ts';

/**
 * Entrega da OS: garantia do reparo (em dias, contados da entrega) e laudo do
 * técnico. O pagamento usa as mesmas contas da venda (calcularVenda).
 */
export const GARANTIA_REPARO_MAXIMA_DIAS = 3650;

export function lerDiasGarantiaReparo(texto: string): number {
  const t = texto.trim();
  if (t === '') return 0;
  const n = Number(t);
  if (!Number.isInteger(n) || n < 0 || n > GARANTIA_REPARO_MAXIMA_DIAS) {
    throw new ErroDominio('GARANTIA_INVALIDA', 'Garantia do reparo em dias, de 0 a 3650.');
  }
  return n;
}

export function lerLaudo(texto: string): string | null {
  const t = texto.replace(/\r\n/g, '\n').trim();
  if (t.length > 1000) throw new ErroDominio('LAUDO_LONGO', 'O laudo passa de 1000 letras. Resuma o que foi feito.');
  return t || null;
}

/** Termo de garantia do reparo, impresso no comprovante de entrega. */
export function termoGarantiaReparo(d: { loja: string; dias: number; ate: string | null }): string[] {
  if (d.dias <= 0 || !d.ate) {
    return [`Este reparo foi entregue sem garantia da ${d.loja}.`];
  }
  return [
    `A ${d.loja} garante o serviço feito e as peças trocadas por ${d.dias} dias, até ${d.ate}.`,
    'A garantia cobre defeito no mesmo serviço ou na peça trocada. Não cobre queda, contato com líquido, tela ou carcaça trincada depois da entrega, nem aparelho aberto por outra pessoa.',
    'Para usar a garantia, traga o aparelho com este comprovante ou o número da OS.',
  ];
}
