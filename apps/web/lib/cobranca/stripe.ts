import 'server-only';
import Stripe from 'stripe';
import { ErroDominio } from '@gestorcell/core';
import { registrarEventoStripe } from '@/lib/db/index.ts';
import { PRECO_STRIPE, type AssinaturaStripe, type AvisoStripe, type DependenciasAviso } from './regras.ts';

// Única porta para a Stripe. A chave secreta vem só da configuração do servidor
// (STRIPE_SECRET_KEY, na Vercel); nunca vai para o navegador nem para o log.
// O número do cartão nunca passa por aqui: é digitado nas páginas da Stripe
// (Checkout e portal).

let cliente: Stripe | undefined;

function stripe(): Stripe {
  const chave = process.env.STRIPE_SECRET_KEY?.trim();
  if (!chave) {
    throw new ErroDominio('COBRANCA_DESLIGADA', 'A assinatura ainda não está disponível. Tente de novo mais tarde ou fale com o suporte.');
  }
  cliente ??= new Stripe(chave, { maxNetworkRetries: 2, appInfo: { name: 'Givtec' } });
  return cliente;
}

/**
 * Cria o cliente da loja na Stripe. A chave de repetição é a loja: chamar de
 * novo (em até 24 h) devolve o mesmo cliente, mesmo que a gravação no nosso
 * banco tenha falhado na primeira vez.
 */
export async function criarClienteStripe(loja: { empresaId: string; nome: string; email: string }): Promise<string> {
  const c = await stripe().customers.create(
    { name: loja.nome, ...(loja.email ? { email: loja.email } : {}), preferred_locales: ['pt-BR'], metadata: { empresa_id: loja.empresaId } },
    { idempotencyKey: `givtec-cliente-${loja.empresaId}` },
  );
  return c.id;
}

/** O preço do plano, achado pelo nome (lookup_key): igual no teste e na produção. */
async function precoDoPlano(): Promise<string> {
  const { data } = await stripe().prices.list({ lookup_keys: [PRECO_STRIPE], active: true, limit: 1 });
  const preco = data[0];
  if (!preco) {
    throw new ErroDominio('COBRANCA_DESLIGADA', 'A assinatura ainda não está disponível (plano não configurado). Fale com o suporte.');
  }
  return preco.id;
}

/** O endereço de volta com o recado da tela (?assinatura=ok|cancelada). */
function comRecado(voltar: string, recado: 'ok' | 'cancelada'): string {
  const u = new URL(voltar);
  u.searchParams.set('assinatura', recado);
  return u.toString();
}

/** Página de pagamento da Stripe para assinar o plano. Devolve o endereço (dura pouco: usar na hora). */
export async function abrirCheckout(p: { cliente: string; empresaId: string; fimDoTeste: number | null; voltar: string }): Promise<string> {
  const sessao = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer: p.cliente,
    client_reference_id: p.empresaId,
    line_items: [{ price: await precoDoPlano(), quantity: 1 }],
    subscription_data: {
      metadata: { empresa_id: p.empresaId },
      ...(p.fimDoTeste ? { trial_end: p.fimDoTeste } : {}),
    },
    locale: 'pt-BR',
    // a conta da Stripe é da Givion; na página de pagamento aparece o produto
    branding_settings: { display_name: 'Givtec' },
    success_url: comRecado(p.voltar, 'ok'),
    cancel_url: comRecado(p.voltar, 'cancelada'),
  });
  if (!sessao.url) throw new Error('A Stripe não devolveu o endereço da página de pagamento.');
  return sessao.url;
}

/** Portal da Stripe (trocar cartão, ver faturas, cancelar). Devolve o endereço (dura pouco). */
export async function abrirPortal(p: { cliente: string; voltar: string }): Promise<string> {
  const sessao = await stripe().billingPortal.sessions.create({ customer: p.cliente, return_url: p.voltar, locale: 'pt-BR' });
  return sessao.url;
}

/** Ligações reais da rota de avisos. Sem a chave do aviso, a rota responde 503. */
export function dependenciasAviso(): DependenciasAviso | null {
  const segredo = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!segredo || !process.env.STRIPE_SECRET_KEY?.trim()) return null;
  return {
    conferir: (corpo, cabecalho) => stripe().webhooks.constructEvent(corpo, cabecalho, segredo) as unknown as AvisoStripe,
    lerAssinatura: async (id) => (await stripe().subscriptions.retrieve(id)) as unknown as AssinaturaStripe,
    registrar: registrarEventoStripe,
    agora: () => new Date(),
  };
}
