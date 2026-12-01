// Orçamento de venda: carrinho do PDV + o que o banco diz → resumo do cliente. Puro.
import {
  calcularVenda, conferirDesconto, ErroDominio, formatarReais, lerPercentual, lerReais, resumirOrcamentoVenda,
  type DescontoInformado, type ResumoOrcamentoVenda, type TabelaTaxas,
} from '@gestorcell/core';
import { ROTULO_CONDICAO } from '../formato.ts';
import type { EstadoPdv } from '../vendas/espera.ts';
import type { ConfigVenda, ItemDoBanco, Permissoes } from '../vendas/regras.ts';

export interface OrcamentoMontado {
  /** Carrinho guardado: o preço é o conferido no servidor, não o que veio da tela. */
  estado: EstadoPdv;
  resumo: ResumoOrcamentoVenda;
}

const precoTexto = (c: number) => formatarReais(c).replace(/^R\$\s*/, '');

function lerDesconto(e: EstadoPdv): DescontoInformado | null {
  if (!e.descTexto.trim()) return null;
  if (e.descTipo === 'percentual') {
    const bps = lerPercentual(e.descTexto, 'desconto');
    return bps > 0 ? { tipo: 'percentual', bps } : null;
  }
  const valor = lerReais(e.descTexto);
  return valor > 0 ? { tipo: 'valor', valor } : null;
}

/**
 * Confere o carrinho com o banco (item à venda, preço, limite de desconto) e
 * monta o resumo do cliente. `modelos`: nomes do catálogo, para a troca não
 * virar um texto livre da tela na página do cliente.
 */
export function montarOrcamento(
  e: EstadoPdv, itens: readonly ItemDoBanco[], modelos: readonly string[], tabela: TabelaTaxas | null, config: ConfigVenda, pode: Permissoes,
): OrcamentoMontado {
  const vistos = new Set<string>();
  const linhas = e.linhas.map((l) => {
    const item = itens.find((i) => i.tipo === l.tipo && i.id === l.id);
    if (!item) throw new ErroDominio('ITEM_INDISPONIVEL', 'Um item do orçamento não está mais disponível. Tire e busque de novo.');
    const chave = `${l.tipo}:${l.id}`;
    if (vistos.has(chave)) throw new ErroDominio('ITEM_REPETIDO', `${item.descricao} está duas vezes no orçamento.`);
    vistos.add(chave);
    if (l.tipo === 'aparelho' && l.quantidade !== 1) throw new ErroDominio('QUANTIDADE_INVALIDA', 'Aparelho vai no orçamento uma vez só.');
    const preco = pode.editarPreco && l.precoTexto.trim() ? lerReais(l.precoTexto) : item.precoTabela;
    if (preco === null) throw new ErroDominio('SEM_PRECO', `${item.descricao} está sem preço. Informe o preço ou peça a quem pode definir.`);
    return { l, item, preco };
  });
  const nomes = new Map(modelos.map((m) => [m.toLowerCase(), m]));
  const trocas = e.trocas.map((t) => {
    const x = (t ?? {}) as Record<string, unknown>;
    const nome = nomes.get(typeof x.modeloTexto === 'string' ? x.modeloTexto.trim().toLowerCase() : '');
    if (!nome) throw new ErroDominio('TROCA_SEM_MODELO', 'Escolha o modelo do aparelho da troca na lista do catálogo.');
    const valor = lerReais(typeof x.valorTexto === 'string' ? x.valorTexto : '');
    return { descricao: nome, valor };
  });
  const venda = calcularVenda({
    itens: linhas.map(({ l, item, preco }) => ({ chave: `${l.tipo}:${l.id}`, quantidade: l.quantidade, precoUnitario: preco, custoUnitario: item.custo })),
    desconto: lerDesconto(e),
    pagamentos: trocas.map((t) => ({ forma: 'troca' as const, valor: t.valor })),
  });
  conferirDesconto(venda.descontoBps, config.descontoMaximoBps, pode.descontoAcimaDoLimite);
  const descricoes = linhas.map(({ item }) => (item.condicao ? `${item.descricao} · ${(ROTULO_CONDICAO[item.condicao] ?? item.condicao).toLowerCase()}` : item.descricao));
  return {
    estado: { ...e, linhas: linhas.map(({ l, preco }) => ({ ...l, precoTexto: precoTexto(preco) })) },
    resumo: resumirOrcamentoVenda(venda, descricoes, trocas, tabela),
  };
}

export const numeroOv = (n: number) => `OV ${String(n).padStart(6, '0')}`;
/** 2026-12-07 → 07/12/2026 */
export const dataBr = (iso: string) => iso.split('-').reverse().join('/');

/** "ou 12x de R$ 287,53"; vazio quando não há parcelado. */
export function textoParcelado(r: ResumoOrcamentoVenda): string {
  return r.parcelado ? `${r.parcelado.parcelas}x de ${formatarReais(r.parcelado.valorParcela)}` : '';
}

export function mensagemOrcamento(o: { loja: string; numero: number; cliente: string | null; validade: string; resumo: ResumoOrcamentoVenda }, link: string): string {
  const primeiro = o.cliente?.trim().split(/\s+/)[0];
  const parcelado = textoParcelado(o.resumo);
  return [
    `${primeiro ? `Olá, ${primeiro}! ` : 'Olá! '}Seu orçamento ${numeroOv(o.numero)} da ${o.loja} está pronto:`,
    `${formatarReais(o.resumo.total)} à vista${parcelado ? ` ou ${parcelado} no crédito` : ''}. Válido até ${dataBr(o.validade)}.`,
    'Veja os detalhes e toque em "Quero comprar":',
    link,
  ].join('\n');
}
