// Assinatura do plano (a loja paga o Givtec). Decisões do dono do produto
// (16/12/2026): cobrança pela Stripe desde o começo, sem beta grátis; um plano
// só, com preço de fundador de R$ 59,90/mês para a primeira leva (mantido enquanto
// a conta ficar ativa); 7 dias de teste com o cartão cadastrado no início;
// pagamento que falha mostra aviso desde a falha e, depois de 15 dias, a loja
// só vê e exporta. Nada é apagado por atraso.
import type { Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import type { DataISO } from './garantia.ts';
import type { Permissao } from './permissoes.ts';

/** Dias grátis antes da primeira cobrança. */
export const DIAS_TESTE = 7;
/** A partir de quantos dias para o fim do teste a tela avisa. */
export const DIAS_AVISO_FIM_TESTE = 2;
/** Dias de pagamento atrasado até a loja ficar só com ver e exportar. */
export const DIAS_ATE_SO_LEITURA = 15;
/** Preço de fundador (o preço cheio, para quem entrar depois, ainda vai ser definido). */
export const PRECO_FUNDADOR: Centavos = 5990;

/**
 * - `cortesia`: loja sem cobrança (as de teste do dono do produto).
 * - `sem_assinatura`: conta criada, cartão ainda não cadastrado.
 * - `em_teste`: nos 7 dias grátis, com cartão cadastrado.
 * - `ativa`: em dia.
 * - `atrasada`: a cobrança falhou; a Stripe tenta de novo.
 * - `cancelada`: a loja cancelou ou a assinatura acabou.
 */
export const SITUACOES_ASSINATURA = ['cortesia', 'sem_assinatura', 'em_teste', 'ativa', 'atrasada', 'cancelada'] as const;
export type SituacaoAssinatura = (typeof SITUACOES_ASSINATURA)[number];

/** O que a loja consegue fazer: tudo, só ver e exportar, ou só assinar. */
export type AcessoDaLoja = 'completo' | 'so_leitura' | 'assinar';

export type AvisoAssinatura =
  | { tipo: 'fim_do_teste'; dias: number; ate: DataISO }
  | { tipo: 'pagamento_atrasado'; diasParaTravar: number }
  | { tipo: 'so_leitura'; motivo: 'atraso' | 'cancelada' }
  | { tipo: 'assinar' };

export interface EstadoAssinatura {
  situacao: SituacaoAssinatura;
  /** Último dia do teste (só em `em_teste`). */
  testeAte?: DataISO | null;
  /** Dia em que a cobrança falhou pela primeira vez (só em `atrasada`). */
  atrasadaDesde?: DataISO | null;
}

function diasEntre(de: DataISO, ate: DataISO): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/** O acesso da loja hoje e o aviso que a tela mostra (null quando não há). */
export function acessoDaLoja(a: EstadoAssinatura, hoje: DataISO): { acesso: AcessoDaLoja; aviso: AvisoAssinatura | null } {
  switch (a.situacao) {
    case 'cortesia':
    case 'ativa':
      return { acesso: 'completo', aviso: null };
    case 'em_teste': {
      if (!a.testeAte) return { acesso: 'completo', aviso: null };
      const dias = Math.max(0, diasEntre(hoje, a.testeAte));
      return { acesso: 'completo', aviso: dias <= DIAS_AVISO_FIM_TESTE ? { tipo: 'fim_do_teste', dias, ate: a.testeAte } : null };
    }
    case 'atrasada': {
      // sem a data da falha, conta a partir de hoje (nunca trava antes do prazo)
      const passados = Math.max(0, diasEntre(a.atrasadaDesde ?? hoje, hoje));
      if (passados >= DIAS_ATE_SO_LEITURA) return { acesso: 'so_leitura', aviso: { tipo: 'so_leitura', motivo: 'atraso' } };
      return { acesso: 'completo', aviso: { tipo: 'pagamento_atrasado', diasParaTravar: DIAS_ATE_SO_LEITURA - passados } };
    }
    case 'cancelada':
      return { acesso: 'so_leitura', aviso: { tipo: 'so_leitura', motivo: 'cancelada' } };
    case 'sem_assinatura':
      return { acesso: 'assinar', aviso: { tipo: 'assinar' } };
  }
}

// Sem acesso completo, a loja ainda leva os dados dela e cuida da assinatura.
const LIBERADAS_SO_LEITURA = new Set<Permissao>(['dados.exportar', 'config.assinatura']);

/** Se uma ação que grava (pela chave de permissão) pode rodar com este acesso. */
export function acaoLiberada(acesso: AcessoDaLoja, permissao: Permissao): boolean {
  if (acesso === 'completo') return true;
  if (acesso === 'so_leitura') return LIBERADAS_SO_LEITURA.has(permissao);
  return permissao === 'config.assinatura';
}

/** Recusa, com a mensagem para a pessoa, a ação que o acesso não deixa. */
export function conferirAcao(acesso: AcessoDaLoja, permissao: Permissao): void {
  if (acaoLiberada(acesso, permissao)) return;
  if (acesso === 'assinar') {
    throw new ErroDominio('ASSINATURA_PENDENTE', 'Para começar a usar, cadastre o cartão em Configurações > Assinatura. Os primeiros 7 dias são grátis.');
  }
  throw new ErroDominio('ASSINATURA_SO_LEITURA', 'A loja está só com consulta porque a assinatura não está em dia. Quem cuida da conta acerta o pagamento em Configurações > Assinatura; os dados continuam lá e podem ser exportados.');
}

/**
 * Situação da loja pela situação da assinatura na Stripe (`subscription.status`).
 * Situação desconhecida devolve null: fica como estava.
 */
export function situacaoPelaStripe(status: string): SituacaoAssinatura | null {
  switch (status) {
    case 'trialing': return 'em_teste';
    case 'active': return 'ativa';
    case 'past_due':
    case 'unpaid':
    case 'paused': return 'atrasada';
    case 'canceled':
    case 'incomplete_expired': return 'cancelada';
    case 'incomplete': return 'sem_assinatura';
    default: return null;
  }
}
