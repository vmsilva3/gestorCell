import { ErroDominio, hojeNoFuso } from '@gestorcell/core';
import { contexto, exigirPermissao } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { lerDadosExportacao, registrarExportacao } from '@/lib/exportar/dados.ts';
import { arquivosDaExportacao, nomeArquivoExportacao, resumoExportacao } from '@/lib/exportar/regras.ts';
import { gerarZip } from '@/lib/exportar/zip.ts';

// Exportar dados da loja (B4): um .zip com uma planilha por assunto. Só quem
// tem "Exportar dados" (por padrão, só o Dono); a leitura e o registro na
// auditoria vão na mesma transação, com a RLS da empresa da sessão.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  let s;
  try { s = await exigirPermissao('dados.exportar'); }
  catch (e) { if (e instanceof ErroDominio) return new Response(e.message, { status: 403 }); throw e; }
  const agora = new Date();
  const dados = await comEmpresa(contexto(s), async (tx) => {
    const d = await lerDadosExportacao(tx);
    await registrarExportacao(tx, contexto(s), resumoExportacao(d));
    return d;
  });
  const geradoEm = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(agora);
  const zip = gerarZip(arquivosDaExportacao(s.empresaNome, geradoEm, dados), agora);
  return new Response(zip as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${nomeArquivoExportacao(s.empresaNome, hojeNoFuso(agora))}"`,
      'Cache-Control': 'no-store',
    },
  });
}
