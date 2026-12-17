import { ErroDominio, gerarCsv, hojeNoFuso, lerPeriodo } from '@gestorcell/core';
import { contexto, exigirPermissaoConsulta } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { CABECALHO_CONTADOR, linhasContador, nomeArquivoContador } from '@/lib/financeiro/contador.ts';
import { movimentosDoPeriodo } from '@/lib/financeiro/dados.ts';

// Exportar para o contador: pagamentos e recebimentos do período (padrão: o mês até hoje).
export async function GET(req: Request): Promise<Response> {
  const s = await exigirPermissaoConsulta('financeiro.ver');
  const url = new URL(req.url);
  let periodo;
  try { periodo = lerPeriodo(url.searchParams.get('de') ?? undefined, url.searchParams.get('ate') ?? undefined, hojeNoFuso()); }
  catch (e) { if (e instanceof ErroDominio) return new Response(e.message, { status: 400 }); throw e; }
  const movs = await comEmpresa(contexto(s), (tx) => movimentosDoPeriodo(tx, periodo.de, periodo.ate));
  return new Response(gerarCsv(CABECALHO_CONTADOR, linhasContador(movs)), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nomeArquivoContador(periodo.de, periodo.ate)}"`, 'Cache-Control': 'no-store' },
  });
}
