// Editar conta: compara o formulário com a conta gravada e devolve só o que mudou.
import { ErroDominio, lerReais, type Centavos, type CampoConta, type Natureza } from '@gestorcell/core';
import type { PessoaInformada } from '../fornecedores/dados.ts';

export interface ContaGravada {
  descricao: string; valor: Centavos; vencimento: string; categoria: string | null; natureza: Natureza | null;
  observacao: string | null; pessoa: string | null; pessoaId: string | null; grupoId: string | null;
  parcela: number | null; parcelas: number | null;
}

/** O que veio do formulário; campo ausente é campo travado, não muda. */
export interface ContaDigitada {
  descricao?: string | undefined; valor?: string | undefined; vencimento?: string | undefined; categoria?: string | undefined;
  natureza?: string | undefined; observacao?: string | undefined; pessoa?: PessoaInformada | undefined;
}

export type Mudancas = Partial<Record<CampoConta, string | number | null>>;

const limpar = (t: string) => t.replace(/\s+/g, ' ').trim();

/** A descrição sem o "(2/3)" que o sistema põe nas parcelas e nos meses. */
export function descricaoBase(c: Pick<ContaGravada, 'descricao' | 'grupoId' | 'parcela' | 'parcelas'>): string {
  const fim = ` (${c.parcela}/${c.parcelas})`;
  return c.grupoId && c.descricao.endsWith(fim) ? c.descricao.slice(0, -fim.length) : c.descricao;
}

/**
 * As mudanças da conta, com os nomes das colunas. A pessoa volta à parte
 * quando o nome mudou, porque quem acha (ou cria) o cadastro é o banco.
 */
export function mudancasDaConta(atual: ContaGravada, d: ContaDigitada): { mudancas: Mudancas; pessoa: PessoaInformada | null } {
  const mudancas: Mudancas = {};
  if (d.descricao !== undefined) {
    const descricao = limpar(d.descricao);
    if (descricao !== limpar(descricaoBase(atual))) {
      if (descricao.length < 2 || descricao.length > 150) throw new ErroDominio('DESCRICAO_INVALIDA', 'Descreva a conta (2 a 150 letras).');
      mudancas.descricao = descricao;
    }
  }
  if (d.valor !== undefined) {
    if (!d.valor.trim()) throw new ErroDominio('VALOR_INVALIDO', 'Informe o valor.');
    const valor = lerReais(d.valor);
    if (valor !== atual.valor) {
      if (valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'O valor precisa ser maior que zero.');
      mudancas.valor = valor;
    }
  }
  if (d.vencimento !== undefined && d.vencimento !== atual.vencimento) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.vencimento)) throw new ErroDominio('VENCIMENTO_INVALIDO', 'Informe o vencimento.');
    mudancas.vencimento = d.vencimento;
  }
  if (d.categoria !== undefined) {
    const categoria = limpar(d.categoria).slice(0, 60) || null;
    if (categoria !== atual.categoria) mudancas.categoria = categoria;
  }
  if (d.natureza !== undefined) {
    const natureza = d.natureza === 'fixa' || d.natureza === 'variavel' ? d.natureza : null;
    if (natureza !== atual.natureza) mudancas.natureza = natureza;
  }
  if (d.observacao !== undefined) {
    const observacao = d.observacao.trim().slice(0, 300) || null;
    if (observacao !== atual.observacao) mudancas.observacao = observacao;
  }
  const mudouPessoa = d.pessoa !== undefined && limpar(d.pessoa.nome) !== limpar(atual.pessoa ?? '');
  return { mudancas, pessoa: mudouPessoa ? d.pessoa! : null };
}
