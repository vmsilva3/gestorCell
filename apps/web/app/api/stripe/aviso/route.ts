import { tratarAviso } from '@/lib/cobranca/regras.ts';
import { dependenciasAviso } from '@/lib/cobranca/stripe.ts';

// Avisos da Stripe (webhook). Rota sem login: quem prova que o aviso veio da
// Stripe é a assinatura (HMAC) do corpo, conferida com STRIPE_WEBHOOK_SECRET.
// Cadastre no painel da Stripe: https://<endereço do app>/api/stripe/aviso,
// com os avisos de AVISOS_TRATADOS (lib/cobranca/regras.ts).
export async function POST(req: Request) {
  const d = dependenciasAviso();
  if (!d) return new Response('Cobrança não configurada neste ambiente.', { status: 503 });
  const corpo = await req.text(); // o corpo cru: a assinatura é do texto exato
  try {
    const r = await tratarAviso(d, corpo, req.headers.get('stripe-signature'));
    if (r.motivo === 'desconhecido') console.warn('Aviso da Stripe de cliente que não é de nenhuma loja.');
    return Response.json({ recebido: r.motivo }, { status: r.status });
  } catch (e) {
    // a Stripe manda de novo mais tarde
    console.error('Falha ao tratar aviso da Stripe', e);
    return new Response('Falha temporária.', { status: 500 });
  }
}
