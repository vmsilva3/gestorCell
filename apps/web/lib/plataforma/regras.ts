// Tela "Lojas novas" (quem administra o Givtec): em que grupo cada loja
// aparece, o que dizer da assinatura e se dá para dar ou tirar a cortesia.
import type { SituacaoAssinatura } from '@gestorcell/core';
import { diaMes } from '../cobranca/tela.ts';

export type GrupoDaLoja = 'esperando' | 'novas' | 'cortesia' | 'demais' | 'recusadas';

/** Ordem dos grupos na tela. */
export const GRUPOS: readonly { grupo: GrupoDaLoja; titulo: string }[] = [
  { grupo: 'esperando', titulo: 'Esperando aprovação' },
  { grupo: 'novas', titulo: 'Criadas nos últimos 30 dias' },
  { grupo: 'cortesia', titulo: 'Em cortesia' },
  { grupo: 'demais', titulo: 'Demais lojas' },
  { grupo: 'recusadas', titulo: 'Recusadas' },
];

export interface LojaParaGrupo {
  situacao: 'aguardando' | 'liberada' | 'recusada';
  criado_em: string;
  assinatura: SituacaoAssinatura | null;
  teste_ate: string | null;
  paga_stripe: boolean;
}

const DIAS_NOVA = 30;

export function grupoDaLoja(l: LojaParaGrupo, agora: Date): GrupoDaLoja {
  if (l.situacao === 'aguardando') return 'esperando';
  if (l.situacao === 'recusada') return 'recusadas';
  if (l.assinatura === 'cortesia') return 'cortesia';
  return agora.getTime() - Date.parse(l.criado_em) < DIAS_NOVA * 86_400_000 ? 'novas' : 'demais';
}

/** A assinatura em poucas palavras, para o cartão da loja. */
export function textoAssinatura(l: LojaParaGrupo): string {
  switch (l.assinatura) {
    case 'cortesia': return 'Cortesia: não paga';
    case 'em_teste': return l.teste_ate ? `Teste grátis até ${diaMes(l.teste_ate)}${l.paga_stripe ? ', com cartão' : ''}` : 'Teste grátis';
    case 'ativa': return 'Assinatura em dia';
    case 'atrasada': return 'Pagamento atrasado';
    case 'sem_assinatura': return 'Teste acabou, sem assinatura';
    case 'cancelada': return 'Assinatura cancelada';
    default: return 'Sem assinatura';
  }
}

/** Qual botão de cortesia mostrar (null: nenhum, porque a loja paga pela Stripe). */
export function botaoCortesia(l: LojaParaGrupo): 'dar' | 'tirar' | null {
  if (l.assinatura === 'cortesia') return 'tirar';
  if (l.paga_stripe && l.assinatura !== 'cancelada') return null;
  return 'dar';
}
