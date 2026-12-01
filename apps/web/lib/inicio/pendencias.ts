// "Precisa de você hoje": transforma o que veio do banco nas linhas da tela,
// com o texto do protótipo e o link para resolver. Puro.
import { formatarReais, formatarReaisCurto, mensagemCobranca, pode } from '@gestorcell/core';
import { linkWhatsapp } from '../recibo/regras.ts';
import type { ComTotal, Pendencias } from './dados.ts';

export type Acao =
  | { tipo: 'link'; texto: string; href: string }
  /** Abre o WhatsApp (outra aba). */
  | { tipo: 'externo'; texto: string; href: string }
  /** Gera o link de acompanhamento e abre o WhatsApp. */
  | { tipo: 'avisar_os'; texto: string; osId: string };

export interface LinhaPendencia { chave: string; cor: 'urgente' | 'pronto' | 'atencao'; titulo: string; detalhe: string; acao: Acao }

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** Quando o resto do tipo não cabe, uma linha leva para a lista completa. */
function resto(c: ComTotal<unknown>, chave: string, cor: LinhaPendencia['cor'], um: string, varios: string, href: string): LinhaPendencia[] {
  const n = c.total - c.linhas.length;
  return n > 0 ? [{ chave, cor, titulo: `Mais ${n} ${n === 1 ? um : varios}`, detalhe: 'Veja a lista completa', acao: { tipo: 'link', texto: 'Ver todas', href } }] : [];
}

/** A pessoa pode ver algum tipo de pendência? Sem nenhum, o bloco não aparece. */
export function vePendencias(permissoes: readonly string[]): boolean {
  return pode(permissoes, 'financeiro.ver') || pode(permissoes, 'os.ver') || pode(permissoes, 'estoque.ver');
}

export function linhasPendencias(p: Pendencias, permissoes: readonly string[], loja: string): LinhaPendencia[] {
  return [
    ...p.contas.linhas.map((c): LinhaPendencia => ({
      chave: `conta-${c.id}`, cor: 'urgente',
      titulo: `Pagar ${c.pessoa ?? c.descricao} · ${formatarReaisCurto(c.falta)}`,
      detalhe: [c.dias === 0 ? 'Vence hoje' : `Venceu há ${dias(c.dias)}`, ...(c.pessoa ? [c.descricao] : [])].join(' · '),
      acao: { tipo: 'link', texto: pode(permissoes, 'financeiro.editar') ? 'Pagar' : 'Ver conta', href: `/financeiro?${new URLSearchParams({ tipo: 'pagar', busca: c.descricao.slice(0, 80) })}` },
    })),
    ...resto(p.contas, 'contas-resto', 'urgente', 'conta para pagar', 'contas para pagar', '/financeiro?tipo=pagar'),
    ...p.cobrancas.linhas.map((c): LinhaPendencia => {
      const unica = c.parcelas.length === 1 ? c.parcelas[0]! : null;
      const qual = unica && unica.parcela !== null && unica.parcelas !== null ? `Parcela ${unica.parcela} de ${unica.parcelas}` : 'Parcela';
      const zap = (c.whatsapp ?? '').replace(/\D/g, '');
      return {
        chave: `cobrar-${c.clienteId}`, cor: 'urgente',
        titulo: `Cobrar ${c.nome} · ${formatarReaisCurto(c.falta)}`,
        detalhe: unica ? `${qual} do crediário, ${dias(c.dias)} atrasada` : `${c.parcelas.length} parcelas do crediário, a mais antiga ${dias(c.dias)} atrasada`,
        acao: zap
          ? { tipo: 'externo', texto: 'Cobrar no WhatsApp', href: linkWhatsapp(zap, mensagemCobranca({ cliente: c.nome, loja, parcelas: c.parcelas, formatar: formatarReais })) }
          : { tipo: 'link', texto: 'Ver crediário', href: '/financeiro/crediario' },
      };
    }),
    ...resto(p.cobrancas, 'cobrar-resto', 'urgente', 'cliente para cobrar', 'clientes para cobrar', '/financeiro/crediario'),
    ...p.osProntas.linhas.map((o): LinhaPendencia => ({
      chave: `os-${o.id}`, cor: 'pronto',
      titulo: `OS #${o.numero} pronta · ${o.aparelho} de ${o.cliente.trim().split(/\s+/)[0]}`,
      detalhe: `Aguardando retirada desde ${o.desde}`,
      acao: { tipo: 'avisar_os', texto: 'Avisar cliente', osId: o.id },
    })),
    ...resto(p.osProntas, 'os-resto', 'pronto', 'OS pronta', 'OS prontas', '/assistencia?status=pronto'),
    ...(p.parados ? [{
      chave: 'parados', cor: 'atencao' as const,
      titulo: p.parados.qtd === 1 ? '1 aparelho parado há mais de 30 dias' : `${p.parados.qtd} aparelhos parados há mais de 30 dias`,
      detalhe: [
        ...(p.parados.custo === null ? [] : [`${formatarReaisCurto(p.parados.custo)} em custo`]),
        p.parados.qtd === 1 ? `é um ${p.parados.maisAntigo} (${dias(p.parados.dias)})` : `o mais antigo é um ${p.parados.maisAntigo} (${dias(p.parados.dias)})`,
      ].join('; ').replace(/^./, (l) => l.toUpperCase()),
      acao: { tipo: 'link' as const, texto: pode(permissoes, 'estoque.editar') ? 'Revisar preços' : 'Ver aparelhos', href: '/estoque?situacao=parados' },
    }] : []),
    ...p.produtos.linhas.map((x): LinhaPendencia => ({
      chave: `produto-${x.id}`, cor: 'atencao',
      titulo: `${x.nome} abaixo do mínimo`,
      detalhe: [`${x.saldo} em estoque, mínimo ${x.minimo}`, ...(x.osNoMes ? [`${x.osNoMes} OS ${x.osNoMes === 1 ? 'usou' : 'usaram'} este mês`] : [])].join(' · '),
      acao: { tipo: 'link', texto: 'Ver estoque', href: `/estoque/produtos/${x.id}` },
    })),
    ...resto(p.produtos, 'produtos-resto', 'atencao', 'item abaixo do mínimo', 'itens abaixo do mínimo', '/estoque/produtos?abaixo=1'),
  ];
}
