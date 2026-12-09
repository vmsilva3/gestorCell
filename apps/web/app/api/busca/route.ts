import { contexto, sessaoLiberada } from '@/lib/auth/sessao.ts';
import { buscarGeral } from '@/lib/busca/dados.ts';
import { lerTermo } from '@/lib/busca/regras.ts';
import { comEmpresa } from '@/lib/db/index.ts';

// Busca geral. POST só para o texto (IMEI, nome, telefone) não ficar no
// endereço nem nos registros do servidor; não grava nada.
export async function POST(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return new Response(null, { status: 401 });
  if (Number(req.headers.get('content-length') ?? '0') > 1000) return new Response(null, { status: 413 });
  let texto: unknown;
  try {
    texto = ((await req.json()) as { texto?: unknown } | null)?.texto;
  } catch {
    return new Response(null, { status: 400 });
  }
  const termo = typeof texto === 'string' ? lerTermo(texto) : null;
  const grupos = termo ? await comEmpresa(contexto(s), (tx) => buscarGeral(tx, termo, s.permissoes)) : [];
  return Response.json({ grupos }, { headers: { 'cache-control': 'no-store' } });
}
