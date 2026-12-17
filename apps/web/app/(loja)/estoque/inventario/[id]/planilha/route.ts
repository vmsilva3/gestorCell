import { gerarCsv, hojeNoFuso } from '@gestorcell/core';
import { contexto, exigirPermissaoConsulta } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { resumoInventario } from '@/lib/inventario/dados.ts';
import { planilhaInventario, type ResumoInventario } from '@/lib/inventario/regras.ts';

// Exportar Excel: a contagem do inventário (aberto: na hora; concluído: o resultado guardado).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const s = await exigirPermissaoConsulta('estoque.inventario');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('Inventário não encontrado.', { status: 404 });
  const r = await comEmpresa(contexto(s), async (tx): Promise<ResumoInventario | null> => {
    const [inv] = await tx<{ status: string; resumo: ResumoInventario | null }[]>`select status, resumo from inventario where id = ${id}`;
    if (!inv) return null;
    return inv.status === 'aberto' ? resumoInventario(tx, id) : inv.resumo;
  });
  if (!r) return new Response('Inventário não encontrado ou cancelado sem resultado.', { status: 404 });
  const { cabecalho, linhas } = planilhaInventario(r);
  return new Response(gerarCsv(cabecalho, linhas), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="inventario-${hojeNoFuso()}.csv"`, 'Cache-Control': 'no-store' },
  });
}
