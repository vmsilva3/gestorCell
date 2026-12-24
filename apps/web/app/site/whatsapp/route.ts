// Botões de WhatsApp da página de venda (public/site/index.html). A página é
// estática e o repositório é público: o número só aparece aqui, no servidor.
// Abre sem login porque "/site" é rota pública (lib/auth/regras.ts).
import { destinoDuvida } from '@/lib/suporte/regras.ts';

export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(null, {
    status: 307,
    headers: { Location: destinoDuvida(process.env.SUPORTE_WHATSAPP), 'Cache-Control': 'no-store' },
  });
}
