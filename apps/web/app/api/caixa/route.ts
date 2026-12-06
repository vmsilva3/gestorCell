import { pode } from '@gestorcell/core';
import { contexto, sessaoLiberada } from '@/lib/auth/sessao.ts';
import { avisoDoCaixa } from '@/lib/caixa/dados.ts';
import { comEmpresa } from '@/lib/db/index.ts';

// Aviso do caixa no menu: o menu fica montado entre as telas, então a situação
// é conferida de novo a cada tela (outra pessoa pode ter aberto ou fechado).
export async function GET() {
  const s = await sessaoLiberada();
  if (!s) return new Response(null, { status: 401 });
  if (!pode(s.permissoes, 'venda.criar')) return new Response(null, { status: 403 });
  return Response.json(await comEmpresa(contexto(s), avisoDoCaixa), { headers: { 'cache-control': 'no-store' } });
}
