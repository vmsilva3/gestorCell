import { ErroDominio, formatarPercentualBps, gerarCsv, hojeNoFuso, lerPeriodo, ROTULO_FORMA_VENDA, type FormaVenda, type ValorCsv } from '@gestorcell/core';
import { contexto, exigirPermissaoConsulta } from '@/lib/auth/sessao.ts';
import { comEmpresa } from '@/lib/db/index.ts';
import { acessoRelatorios } from '@/lib/relatorios/catalogo.ts';
import { relatorioComissao, relatorioCrediario, relatorioEstoque, relatorioOs, relatorioVendas } from '@/lib/relatorios/dados.ts';

// Planilha (CSV para Excel em português) do relatório escolhido.
export async function GET(req: Request): Promise<Response> {
  const s = await exigirPermissaoConsulta('relatorios.ver');
  const url = new URL(req.url);
  // mesmas regras da tela: faturamento, lucro, comissão e crediário só com a permissão de ver
  const acesso = acessoRelatorios(s.permissoes);
  const tipo = acesso.tipos.find((t) => t === (url.searchParams.get('tipo') ?? 'vendas'));
  if (!tipo) return new Response('SEM_PERMISSAO: Este relatório não está liberado para o seu perfil. Peça ao dono da loja para liberar em Configurações › Usuários e permissões.', { status: 403 });
  const hoje = hojeNoFuso();
  let periodo;
  try { periodo = lerPeriodo(url.searchParams.get('de') ?? undefined, url.searchParams.get('ate') ?? undefined, hoje); }
  catch (e) { if (e instanceof ErroDominio) return new Response(e.message, { status: 400 }); throw e; }
  const lucro = acesso.lucro;
  const custo = acesso.custo;
  const faturado = acesso.faturamento;
  const r = (c: number): ValorCsv => ({ centavos: c });
  const { cabecalho, linhas } = await comEmpresa(contexto(s), async (tx): Promise<{ cabecalho: string[]; linhas: ValorCsv[][] }> => {
    if (tipo === 'estoque') {
      const e = await relatorioEstoque(tx, hoje);
      return {
        cabecalho: ['Aparelho', 'Condição', 'IMEI ou série', 'Situação', 'Dias no estoque', ...(custo ? ['Custo'] : []), 'Preço'],
        linhas: e.map((i) => [i.descricao, i.condicao, i.imei, i.status, i.dias, ...(custo ? [r(i.custo)] : []), i.preco === null ? null : r(i.preco)]),
      };
    }
    if (tipo === 'os') {
      const o = await relatorioOs(tx, periodo);
      return {
        cabecalho: ['Técnico', 'Entregues no período', ...(faturado ? ['Faturado'] : []), ...(lucro ? ['Lucro'] : []), 'Abertas agora'],
        linhas: o.map((t) => [t.tecnico, t.entregues, ...(faturado ? [r(t.faturado)] : []), ...(lucro ? [r(t.lucro)] : []), t.abertas]),
      };
    }
    if (tipo === 'crediario') {
      const c = await relatorioCrediario(tx, hoje);
      return { cabecalho: ['Cliente', 'WhatsApp', 'Parcela', 'Vencimento', 'Falta', 'Vencida'], linhas: c.map((p) => [p.cliente, p.whatsapp, p.descricao, p.vencimento, r(p.falta), p.vencida ? 'sim' : 'não']) };
    }
    if (tipo === 'comissao') {
      const c = await relatorioComissao(tx, periodo);
      return {
        cabecalho: ['Pessoa', 'Vendas', 'Comissão das vendas', 'OS', 'Comissão dos serviços', 'Total'],
        linhas: [
          ...c.pessoas.map((x) => [x.nome, x.vendas, r(x.comissaoVendas), x.os, r(x.comissaoServicos), r(x.total)]),
          [], ['Documento', 'Data', 'Pessoa', ...(lucro ? ['Base'] : []), '%', 'Comissão'],
          ...c.linhas.map((l) => [`${l.tipo === 'venda' ? 'VD' : 'OS'} ${String(l.numero).padStart(6, '0')}`, l.data, l.pessoa, ...(lucro ? [r(l.base)] : []), formatarPercentualBps(l.bps), r(l.comissao)]),
        ],
      };
    }
    const v = await relatorioVendas(tx, periodo);
    return {
      cabecalho: ['Venda', 'Data', 'Cliente', 'Vendedor', 'Total', ...(lucro ? ['Custo', 'Taxas', 'Lucro'] : [])],
      linhas: [
        ...v.vendas.map((x) => [`VD ${String(x.numero).padStart(6, '0')}`, x.data, x.cliente ?? 'Consumidor', x.vendedor, r(x.total), ...(lucro ? [r(x.custo), r(x.taxas), r(x.lucro)] : [])]),
        [], ['Forma de pagamento', 'Pagamentos', 'Total'],
        ...v.porForma.map((f) => [ROTULO_FORMA_VENDA[f.forma as FormaVenda] ?? f.forma, f.qtd, r(f.total)]),
      ],
    };
  });
  const nome = `relatorio-${tipo}-${tipo === 'estoque' || tipo === 'crediario' ? hoje : `${periodo.de}-a-${periodo.ate}`}.csv`;
  return new Response(gerarCsv(cabecalho, linhas), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nome}"`, 'Cache-Control': 'no-store' },
  });
}
