import { percentualDe, type Centavos, type PontosBase } from './dinheiro.ts';

/**
 * Comissão da equipe. Vendedor ganha sobre as vendas (sobre o total ou sobre
 * o lucro, a loja escolhe) e técnico ganha sobre os serviços (mão de obra) da
 * OS entregue. O percentual fica gravado na venda e na OS quando acontecem:
 * mudar o percentual depois não muda o que já foi vendido.
 */
export type BaseComissao = 'total' | 'lucro';

export const ROTULO_BASE_COMISSAO: Readonly<Record<BaseComissao, string>> = {
  total: 'Sobre o total vendido',
  lucro: 'Sobre o lucro (total menos custo e taxas)',
};

export interface VendaComissionada {
  total: Centavos;
  custo: Centavos;
  taxas: Centavos;
  bps: PontosBase;
  base: BaseComissao;
}

/** Valor sobre o qual a comissão da venda incide. Lucro negativo não gera comissão negativa. */
export function baseDaVenda(v: VendaComissionada): Centavos {
  return v.base === 'total' ? v.total : Math.max(0, v.total - v.custo - v.taxas);
}

export function comissaoDaVenda(v: VendaComissionada): Centavos {
  return percentualDe(baseDaVenda(v), v.bps);
}

export interface PessoaComissao {
  id: string;
  nome: string;
  vendas: number;
  baseVendas: Centavos;
  comissaoVendas: Centavos;
  os: number;
  baseServicos: Centavos;
  comissaoServicos: Centavos;
  total: Centavos;
}

/**
 * Soma a comissão de cada pessoa no período. Venda ou OS com 0% não conta
 * (quem não ganha comissão não aparece). A comissão é por venda e por OS,
 * arredondada em cada uma, como sai no detalhe.
 */
export function resumirComissoes(
  vendas: readonly (VendaComissionada & { pessoaId: string; pessoa: string })[],
  servicos: readonly { pessoaId: string; pessoa: string; servicos: Centavos; bps: PontosBase }[],
): PessoaComissao[] {
  const mapa = new Map<string, PessoaComissao>();
  const de = (id: string, nome: string) => {
    let p = mapa.get(id);
    if (!p) {
      p = { id, nome, vendas: 0, baseVendas: 0, comissaoVendas: 0, os: 0, baseServicos: 0, comissaoServicos: 0, total: 0 };
      mapa.set(id, p);
    }
    return p;
  };
  for (const v of vendas) {
    if (v.bps <= 0) continue;
    const p = de(v.pessoaId, v.pessoa);
    p.vendas += 1;
    p.baseVendas += baseDaVenda(v);
    p.comissaoVendas += comissaoDaVenda(v);
  }
  for (const s of servicos) {
    if (s.bps <= 0) continue;
    const p = de(s.pessoaId, s.pessoa);
    p.os += 1;
    p.baseServicos += s.servicos;
    p.comissaoServicos += percentualDe(s.servicos, s.bps);
  }
  for (const p of mapa.values()) p.total = p.comissaoVendas + p.comissaoServicos;
  return [...mapa.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
}
