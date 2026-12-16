// Assinatura do plano (a loja paga o Givtec). Decisões do dono do produto
// (16/12/2026, ADR 0005): cobrança pela Stripe desde o começo, sem beta grátis;
// um plano só, com preço de fundador de R$ 59,90/mês para a primeira leva
// (mantido enquanto a conta ficar ativa); 7 dias de teste SEM cartão, desde a
// criação da conta (o cartão vem para continuar; sem ele, no 8º dia a loja só
// vê e exporta até assinar); pagamento que falha mostra aviso desde a falha e,
// depois de 15 dias, a loja só vê e exporta. Nada é apagado por atraso.
import type { Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';
import type { DataISO } from './garantia.ts';
import type { Permissao } from './permissoes.ts';

/** Dias grátis desde a criação da conta. */
export const DIAS_TESTE = 7;
/** A partir de quantos dias para o fim do teste a tela avisa. */
export const DIAS_AVISO_FIM_TESTE = 2;
/** Dias de pagamento atrasado até a loja ficar só com ver e exportar. */
export const DIAS_ATE_SO_LEITURA = 15;
/** Preço de fundador (o preço cheio, para quem entrar depois, ainda vai ser definido). */
export const PRECO_FUNDADOR: Centavos = 5990;

/**
 * - `cortesia`: loja sem cobrança (as de teste do dono do produto).
 * - `em_teste`: nos 7 dias grátis, com ou sem cartão.
 * - `sem_assinatura`: o teste acabou e a loja não assinou.
 * - `ativa`: em dia.
 * - `atrasada`: a cobrança falhou; a Stripe tenta de novo.
 * - `cancelada`: a loja cancelou ou a assinatura acabou.
 */
export const SITUACOES_ASSINATURA = ['cortesia', 'sem_assinatura', 'em_teste', 'ativa', 'atrasada', 'cancelada'] as const;
export type SituacaoAssinatura = (typeof SITUACOES_ASSINATURA)[number];

/** O que a loja consegue fazer: tudo, ou só ver e exportar (e cuidar da assinatura). */
export type AcessoDaLoja = 'completo' | 'so_leitura';

export type AvisoAssinatura =
  | { tipo: 'fim_do_teste'; dias: number; ate: DataISO; assinou: boolean }
  | { tipo: 'pagamento_atrasado'; diasParaTravar: number }
  | { tipo: 'so_leitura'; motivo: 'teste_acabou' | 'atraso' | 'cancelada' };

export interface EstadoAssinatura {
  situacao: SituacaoAssinatura;
  /** Último dia do teste. */
  testeAte?: DataISO | null;
  /** Dia em que a cobrança falhou pela primeira vez (só em `atrasada`). */
  atrasadaDesde?: DataISO | null;
  /** Já cadastrou o cartão (tem assinatura na Stripe). */
  assinou?: boolean;
}

export interface AcessoAssinatura { acesso: AcessoDaLoja; aviso: AvisoAssinatura | null }

const COMPLETO: AcessoAssinatura = { acesso: 'completo', aviso: null };
const soLeitura = (motivo: 'teste_acabou' | 'atraso' | 'cancelada'): AcessoAssinatura => ({ acesso: 'so_leitura', aviso: { tipo: 'so_leitura', motivo } });

function diasEntre(de: DataISO, ate: DataISO): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/** O acesso da loja hoje e o aviso que a tela mostra (null quando não há). */
export function acessoDaLoja(a: EstadoAssinatura, hoje: DataISO): AcessoAssinatura {
  switch (a.situacao) {
    case 'cortesia':
    case 'ativa':
      return COMPLETO;
    case 'em_teste': {
      if (!a.testeAte) return COMPLETO;
      const dias = diasEntre(hoje, a.testeAte);
      const assinou = a.assinou === true;
      if (dias < 0) {
        // com cartão, a Stripe cobra e muda a situação; até o aviso chegar, segue liberada
        return assinou ? COMPLETO : soLeitura('teste_acabou');
      }
      return dias <= DIAS_AVISO_FIM_TESTE ? { acesso: 'completo', aviso: { tipo: 'fim_do_teste', dias, ate: a.testeAte, assinou } } : COMPLETO;
    }
    case 'sem_assinatura':
      return soLeitura('teste_acabou');
    case 'atrasada': {
      // sem a data da falha, conta a partir de hoje (nunca trava antes do prazo)
      const passados = Math.max(0, diasEntre(a.atrasadaDesde ?? hoje, hoje));
      if (passados >= DIAS_ATE_SO_LEITURA) return soLeitura('atraso');
      return { acesso: 'completo', aviso: { tipo: 'pagamento_atrasado', diasParaTravar: DIAS_ATE_SO_LEITURA - passados } };
    }
    case 'cancelada':
      return soLeitura('cancelada');
  }
}

// Só com ver e exportar, a loja ainda leva os dados dela e cuida da assinatura.
const LIBERADAS_SO_LEITURA = new Set<Permissao>(['dados.exportar', 'config.assinatura']);

/** Se uma ação que grava (pela chave de permissão) pode rodar com este acesso. */
export function acaoLiberada(acesso: AcessoDaLoja, permissao: Permissao): boolean {
  return acesso === 'completo' || LIBERADAS_SO_LEITURA.has(permissao);
}

/** Recusa, com a mensagem para a pessoa, a ação que o acesso não deixa. */
export function conferirAcao(a: AcessoAssinatura, permissao: Permissao): void {
  if (acaoLiberada(a.acesso, permissao)) return;
  if (a.aviso?.tipo === 'so_leitura' && a.aviso.motivo === 'teste_acabou') {
    throw new ErroDominio('ASSINATURA_PENDENTE', 'Os 7 dias de teste acabaram. Para continuar registrando, quem cuida da conta cadastra o cartão em Configurações > Assinatura. Seus dados continuam aqui e podem ser exportados.');
  }
  throw new ErroDominio('ASSINATURA_SO_LEITURA', 'A loja está só com consulta porque a assinatura não está em dia. Quem cuida da conta acerta o pagamento em Configurações > Assinatura. Seus dados continuam aqui e podem ser exportados.');
}

/**
 * Situação da loja pela situação da assinatura na Stripe (`subscription.status`).
 * Devolve null para manter a situação: as de pagamento ainda não concluído
 * (`incomplete`, `incomplete_expired`) não tiram a loja do teste, e as
 * desconhecidas não mudam nada.
 */
export function situacaoPelaStripe(status: string): SituacaoAssinatura | null {
  switch (status) {
    case 'trialing': return 'em_teste';
    case 'active': return 'ativa';
    case 'past_due':
    case 'unpaid':
    case 'paused': return 'atrasada';
    case 'canceled': return 'cancelada';
    default: return null;
  }
}
