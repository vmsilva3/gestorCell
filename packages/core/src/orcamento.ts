import { garantirCentavos, lerReais, type Centavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/**
 * Orçamento da OS: serviços (do cadastro da loja) e peças/acessórios (do
 * estoque). O preço é o do cadastro na hora de incluir, e pode ser ajustado.
 * A peça só sai do estoque na entrega (etapa 3-4); aqui é só o valor.
 */
export type TipoItemOrcamento = 'servico' | 'peca';

export interface ItemOrcamento {
  tipo: TipoItemOrcamento;
  quantidade: number;
  precoUnitario: Centavos;
}

export const QUANTIDADE_MAXIMA_ITEM_OS = 99;
export const ITENS_MAXIMOS_ORCAMENTO = 30;

export function totalDoItem(i: ItemOrcamento): Centavos {
  garantirCentavos(i.precoUnitario, 'preço');
  return i.precoUnitario * i.quantidade;
}

/** Total do orçamento (o banco reconfere ao enviar). */
export function totalOrcamento(itens: readonly ItemOrcamento[]): Centavos {
  return itens.reduce((t, i) => t + totalDoItem(i), 0);
}

/** Lê quantidade e preço digitados para um item novo do orçamento. */
export function lerItemOrcamento(d: { tipo: string; quantidade: string; preco: string }): ItemOrcamento {
  if (d.tipo !== 'servico' && d.tipo !== 'peca') throw new ErroDominio('ITEM_OS_TIPO', 'Escolha serviço ou peça.');
  const q = d.quantidade.trim() === '' ? 1 : Number(d.quantidade.trim());
  if (!Number.isInteger(q) || q < 1 || q > QUANTIDADE_MAXIMA_ITEM_OS) {
    throw new ErroDominio('QUANTIDADE_INVALIDA', `Quantidade de 1 a ${QUANTIDADE_MAXIMA_ITEM_OS}.`);
  }
  if (d.preco.trim() === '') throw new ErroDominio('PRECO_OBRIGATORIO', 'Informe o preço do item.');
  const preco = lerReais(d.preco);
  if (preco < 0) throw new ErroDominio('PRECO_INVALIDO', 'O preço não pode ser negativo.');
  return { tipo: d.tipo, quantidade: q, precoUnitario: preco };
}

/** Nome e preço de um serviço do cadastro da loja. */
export function lerServico(d: { nome: string; preco: string }): { nome: string; preco: Centavos | null } {
  const nome = d.nome.replace(/\s+/g, ' ').trim();
  if (nome.length < 2 || nome.length > 120) throw new ErroDominio('SERVICO_NOME', 'Dê um nome ao serviço (2 a 120 letras).');
  if (d.preco.trim() === '') return { nome, preco: null };
  const preco = lerReais(d.preco);
  if (preco < 0) throw new ErroDominio('PRECO_INVALIDO', 'O preço não pode ser negativo.');
  return { nome, preco };
}

/** Situação do orçamento para a tela, a partir das datas gravadas. */
export type SituacaoOrcamento = 'rascunho' | 'enviado' | 'aprovado' | 'recusado';

export function situacaoOrcamento(o: { enviadoEm: string | null; aprovadoEm: string | null; recusadoEm: string | null }): SituacaoOrcamento {
  if (o.aprovadoEm) return 'aprovado';
  if (o.recusadoEm) return 'recusado';
  if (o.enviadoEm) return 'enviado';
  return 'rascunho';
}

export const ROTULO_SITUACAO_ORCAMENTO: Record<SituacaoOrcamento, string> = {
  rascunho: 'Em montagem',
  enviado: 'Aguardando o cliente',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
};
