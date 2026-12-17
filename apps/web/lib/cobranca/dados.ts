// Assinatura da loja no banco (migração 0062). Roda dentro de `comEmpresa`: a
// RLS só deixa ver a loja da sessão. A aplicação só lê; grava só pelas funções
// do banco (ligar_cliente_stripe aqui; registrar_evento_stripe em lib/db).
import type { SituacaoAssinatura } from '@gestorcell/core';
import type { Transacao } from '../db/acesso.ts';

export interface AssinaturaDaLoja {
  situacao: SituacaoAssinatura;
  testeAte: string | null;
  atrasadaDesde: string | null;
  preco: number | null;
  stripeCliente: string | null;
  stripeAssinatura: string | null;
}

/** A assinatura da loja da sessão; sem linha (não deveria acontecer), sem assinatura. */
export async function lerAssinatura(tx: Transacao): Promise<AssinaturaDaLoja> {
  const [a] = await tx<AssinaturaDaLoja[]>`
    select situacao, to_char(teste_ate, 'YYYY-MM-DD') as "testeAte", to_char(atrasada_desde, 'YYYY-MM-DD') as "atrasadaDesde",
           preco, stripe_cliente as "stripeCliente", stripe_assinatura as "stripeAssinatura"
      from assinatura`;
  return a ?? { situacao: 'sem_assinatura', testeAte: null, atrasadaDesde: null, preco: null, stripeCliente: null, stripeAssinatura: null };
}

/** Liga a loja da sessão ao cliente da Stripe (o mesmo de novo não muda nada). */
export async function ligarClienteStripe(tx: Transacao, cliente: string): Promise<void> {
  await tx`select ligar_cliente_stripe(${cliente})`;
}
