/**
 * Prazo dos links do cliente (decisão do dono do produto em 17/12/2026). O
 * banco confere o prazo na leitura pelo link (migração 0066, mesmos números;
 * o teste links.test.ts compara).
 *
 * - Recibo (/r/…): 1 ano, contado de quando o link foi gerado.
 * - Acompanhar a OS (/acompanhar/…): enquanto a OS está aberta e 90 dias
 *   depois de entregue, sem conserto ou cancelada.
 * - Orçamento (/o/…): até 90 dias depois de vencer.
 *
 * "Gerar link novo" troca o código do link: o anterior para de abrir na hora.
 */
export const PRAZO_LINK_RECIBO_DIAS = 365;
export const PRAZO_LINK_OS_DIAS = 90;
export const PRAZO_LINK_ORCAMENTO_DIAS = 90;

export type TipoLinkCliente = 'recibo' | 'os' | 'orcamento';

export function ehTipoLinkCliente(v: string): v is TipoLinkCliente {
  return v === 'recibo' || v === 'os' || v === 'orcamento';
}
