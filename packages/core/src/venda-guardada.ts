// Venda sem internet: a venda fica guardada no aparelho e é enviada quando a
// conexão volta. Decisões do dono do produto (09/12/2026): vale dinheiro,
// cartão, Pix e crediário; troca só com internet; a venda pode ficar guardada
// até 3 dias, com aviso a partir de 24 horas; o que der problema ao enviar
// fica pendente para alguém resolver (nada se grava sozinho).
import { ErroDominio } from './erros.ts';

/** Até quando a venda guardada pode ser enviada como foi feita. */
export const PRAZO_VENDA_GUARDADA_HORAS = 72;
/** A partir de quando a tela avisa que a venda está guardada há muito tempo. */
export const AVISO_VENDA_GUARDADA_HORAS = 24;
/** Folga para o relógio do aparelho adiantado em relação ao servidor. */
export const FOLGA_RELOGIO_MINUTOS = 5;

export type SituacaoVendaGuardada = 'em_dia' | 'atrasada' | 'vencida';

const HORA = 3_600_000;

export function situacaoDaVendaGuardada(vendidaEm: Date, agora: Date = new Date()): SituacaoVendaGuardada {
  const horas = (agora.getTime() - vendidaEm.getTime()) / HORA;
  if (horas > PRAZO_VENDA_GUARDADA_HORAS) return 'vencida';
  if (horas >= AVISO_VENDA_GUARDADA_HORAS) return 'atrasada';
  return 'em_dia';
}

/**
 * Confere a hora em que a venda foi feita sem internet antes de gravar:
 * não pode estar no futuro (além da folga do relógio) nem passar do prazo.
 */
export function conferirVendaGuardada(vendidaEm: Date, agora: Date = new Date()): void {
  if (Number.isNaN(vendidaEm.getTime())) {
    throw new ErroDominio('VENDA_GUARDADA_DATA', 'A hora da venda guardada não foi reconhecida. Abra a venda no Vender e finalize de novo.');
  }
  if (vendidaEm.getTime() > agora.getTime() + FOLGA_RELOGIO_MINUTOS * 60_000) {
    throw new ErroDominio('VENDA_GUARDADA_DATA', 'A hora deste aparelho está adiantada. Acerte o relógio e abra a venda no Vender para finalizar.');
  }
  if (situacaoDaVendaGuardada(vendidaEm, agora) === 'vencida') {
    throw new ErroDominio('VENDA_GUARDADA_VENCIDA', `A venda ficou guardada mais de ${PRAZO_VENDA_GUARDADA_HORAS / 24} dias. Abra no Vender, confira com o cliente e finalize de novo.`);
  }
}

/**
 * O que impede guardar a venda sem internet (null quando pode guardar).
 * Troca precisa conferir o IMEI do aparelho do cliente e gerar o termo; IMEI
 * pendente precisa ser gravado antes de vender: os dois só com internet.
 */
export function motivoParaNaoGuardar(c: { trocas: number; imeiPendente: boolean }): string | null {
  if (c.trocas > 0) return 'Sem internet não dá para fazer troca. Tire a troca ou espere a conexão voltar.';
  if (c.imeiPendente) return 'Sem internet não dá para informar o IMEI pendente. Tire o aparelho ou espere a conexão voltar.';
  return null;
}
