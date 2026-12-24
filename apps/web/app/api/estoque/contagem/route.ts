import { pode } from '@gestorcell/core';
import { contexto, sessaoLiberada } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { contarEstoque } from '@/lib/estoque/consulta.ts';
import { lerFiltros, parametrosDe } from '@/lib/estoque/filtros.ts';

// Quantos aparelhos os filtros do Estoque mostram, antes de aplicar ("Ver 8
// aparelhos"). POST só para a busca (IMEI) não ficar nos registros do
// servidor; não grava nada.
export async function POST(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return new Response(null, { status: 401 });
  if (!pode(s.permissoes, 'estoque.ver')) return new Response(null, { status: 403 });
  if (Number(req.headers.get('content-length') ?? '0') > 2000) return new Response(null, { status: 413 });
  let filtros: unknown;
  try {
    filtros = ((await req.json()) as { filtros?: unknown } | null)?.filtros;
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof filtros !== 'string') return new Response(null, { status: 400 });
  const lidos = lerFiltros(parametrosDe(new URLSearchParams(filtros)));
  return Response.json(await comEmpresa(contexto(s), (tx) => contarEstoque(tx, lidos)), { headers: { 'cache-control': 'no-store' } });
}
