// Regras puras da ligação com a Stripe (cobrança C3), sem Next, sem banco e sem
// rede, para testar. O que fala com a Stripe mora em stripe.ts; o banco, em
// lib/db (registrarEventoStripe) e dados.ts.
//
// Avisos da Stripe chegam repetidos, fora de ordem ou antes de a nossa gravação
// terminar. Por isso o aviso só diz QUAL assinatura mudou: a situação é lida de
// novo na Stripe na hora, e a hora dessa leitura vai para o banco, que só aceita
// uma leitura mais nova que a última aplicada (registrar_evento_stripe).
import { situacaoPelaStripe, type SituacaoAssinatura } from '@gestorcell/core';

/** Avisos que a rota trata. Assine estes no painel da Stripe (Webhooks). */
export const AVISOS_TRATADOS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
] as const;

/** Nome do preço na Stripe (lookup_key): o mesmo no modo de teste e na produção. */
export const PRECO_STRIPE = 'givtec_fundador_mensal';

/** A Stripe só aceita fim de teste no Checkout com 48 horas de antecedência. */
const MINIMO_TESTE_CHECKOUT_MS = 48 * 3600 * 1000;

type Id = string | { id: string } | null | undefined;
const idDe = (v: Id): string | null => (typeof v === 'string' ? v : v?.id ?? null);

/** Só o que lemos de um aviso da Stripe. */
export interface AvisoStripe {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

/** A assinatura que o aviso mudou, ou null quando o aviso não é de assinatura. */
export function assinaturaDoAviso(aviso: AvisoStripe): string | null {
  if (!(AVISOS_TRATADOS as readonly string[]).includes(aviso.type)) return null;
  const o = aviso.data.object as {
    id?: string;
    mode?: string;
    subscription?: Id;
    parent?: { subscription_details?: { subscription?: Id } | null } | null;
  };
  switch (aviso.type) {
    case 'checkout.session.completed':
      return o.mode === 'subscription' ? idDe(o.subscription) : null;
    case 'invoice.paid':
    case 'invoice.payment_failed':
      // versões novas da API: invoice.parent.subscription_details; antigas: invoice.subscription
      return idDe(o.parent?.subscription_details?.subscription) ?? idDe(o.subscription);
    default:
      return o.id ?? null;
  }
}

/** Só o que lemos de uma assinatura da Stripe. */
export interface AssinaturaStripe {
  id: string;
  status: string;
  customer: Id;
  trial_end: number | null;
  items: { data: { price: { unit_amount: number | null } }[] };
}

/** Dia (AAAA-MM-DD) em São Paulo de um instante em segundos (padrão da Stripe). */
export function diaEmSaoPaulo(segundos: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(segundos * 1000));
}

/** Os parâmetros de registrar_evento_stripe. */
export interface EventoParaBanco {
  eventoId: string;
  tipo: string;
  lidaEm: Date;
  cliente: string;
  assinatura: string;
  situacao: SituacaoAssinatura | null;
  testeAte: string | null;
  preco: number | null;
}

/** Converte a assinatura lida agora na Stripe no que o banco grava. */
export function eventoParaBanco(aviso: AvisoStripe, a: AssinaturaStripe, lidaEm: Date): EventoParaBanco | null {
  const cliente = idDe(a.customer);
  if (!cliente) return null;
  const preco = a.items.data[0]?.price.unit_amount;
  return {
    eventoId: aviso.id,
    tipo: aviso.type,
    lidaEm,
    cliente,
    assinatura: a.id,
    situacao: situacaoPelaStripe(a.status),
    testeAte: a.status === 'trialing' && a.trial_end ? diaEmSaoPaulo(a.trial_end) : null,
    preco: typeof preco === 'number' && Number.isInteger(preco) && preco >= 0 ? preco : null,
  };
}

/**
 * Fim do teste para o Checkout: quem assina no meio dos 7 dias grátis não perde
 * os dias que faltam (a primeira cobrança vem no fim do teste). O teste acaba no
 * fim do dia `testeAte` em São Paulo (meia-noite do dia seguinte, -03:00). Com
 * menos de 48 horas, a Stripe recusa: aí a cobrança começa na hora.
 */
export function fimDoTesteParaCheckout(testeAte: string | null | undefined, agora: Date): number | null {
  if (!testeAte || !/^\d{4}-\d{2}-\d{2}$/.test(testeAte)) return null;
  const fim = Date.parse(`${testeAte}T23:59:59-03:00`);
  if (Number.isNaN(fim) || fim - agora.getTime() < MINIMO_TESTE_CHECKOUT_MS) return null;
  return Math.floor(fim / 1000);
}

/** Resultado da rota de avisos, com o status HTTP que a Stripe recebe. */
export type RespostaAviso =
  | { status: 400; motivo: 'assinatura_invalida' }
  | { status: 200; motivo: 'ignorado' | 'aplicado' | 'repetido' | 'antigo' | 'desconhecido' };

export interface DependenciasAviso {
  /** Confere a assinatura do aviso (HMAC) e devolve o aviso, ou lança. */
  conferir(corpo: string, cabecalho: string): AvisoStripe;
  lerAssinatura(id: string): Promise<AssinaturaStripe>;
  registrar(e: EventoParaBanco): Promise<'aplicado' | 'repetido' | 'antigo' | 'desconhecido'>;
  agora(): Date;
}

/**
 * Trata um aviso da Stripe. Erro ao ler a Stripe ou gravar no banco sobe (a rota
 * responde 500 e a Stripe manda de novo mais tarde).
 */
export async function tratarAviso(d: DependenciasAviso, corpo: string, cabecalho: string | null): Promise<RespostaAviso> {
  let aviso: AvisoStripe;
  try {
    if (!cabecalho) throw new Error('sem cabeçalho');
    aviso = d.conferir(corpo, cabecalho);
  } catch {
    return { status: 400, motivo: 'assinatura_invalida' };
  }
  const id = assinaturaDoAviso(aviso);
  if (!id) return { status: 200, motivo: 'ignorado' };
  // a hora vem ANTES da leitura: uma leitura mais velha nunca ganha uma hora mais nova
  const lidaEm = d.agora();
  const assinatura = await d.lerAssinatura(id);
  const evento = eventoParaBanco(aviso, assinatura, lidaEm);
  if (!evento) return { status: 200, motivo: 'ignorado' };
  return { status: 200, motivo: await d.registrar(evento) };
}
