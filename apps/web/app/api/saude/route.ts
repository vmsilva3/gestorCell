// Verificação de vida para o deploy. Não toca no banco nem expõe versão.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ ok: true });
}
