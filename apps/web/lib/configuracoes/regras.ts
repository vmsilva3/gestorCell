// Regras das Configurações (dados da loja e numeração). Puras.
import { cnpjValido, normalizarCnpj } from '@gestorcell/core';

export type ChaveNumeracao = 'venda' | 'os' | 'entrada';
export const NUMERACOES: readonly { chave: ChaveNumeracao; rotulo: string; prefixo: string }[] = [
  { chave: 'venda', rotulo: 'Vendas', prefixo: 'VD' },
  { chave: 'os', rotulo: 'Ordens de serviço', prefixo: 'OS' },
  { chave: 'entrada', rotulo: 'Entradas de aparelhos', prefixo: 'EN' },
];

export interface DadosLoja {
  nome: string;
  cnpj: string | null;
}

export function validarDadosLoja(entrada: { nome: unknown; cnpj: unknown }): { dados: DadosLoja; erros: Partial<Record<'nome' | 'cnpj', string>> } {
  const nome = typeof entrada.nome === 'string' ? entrada.nome.replace(/\s+/g, ' ').trim() : '';
  const cnpjTexto = typeof entrada.cnpj === 'string' ? entrada.cnpj.trim() : '';
  const erros: Partial<Record<'nome' | 'cnpj', string>> = {};
  if (!nome) erros.nome = 'Informe o nome da loja.';
  else if (nome.length > 120) erros.nome = 'Use no máximo 120 caracteres.';
  let cnpj: string | null = null;
  if (cnpjTexto) {
    if (cnpjValido(cnpjTexto)) cnpj = normalizarCnpj(cnpjTexto);
    else erros.cnpj = 'CNPJ inválido. Confira os 14 caracteres (o CNPJ novo tem letras e números).';
  }
  return { dados: { nome, cnpj }, erros };
}

/** Próximo número de uma sequência: inteiro de 1 a 999.999.999 (aceita "1.271"). */
export function lerNumeracao(chave: unknown, texto: unknown): { chave: ChaveNumeracao; inicio: number } | { erro: string } {
  const c = NUMERACOES.find((n) => n.chave === chave)?.chave;
  if (!c) return { erro: 'Numeração desconhecida.' };
  const t = typeof texto === 'string' ? texto.replace(/[.\s]/g, '') : '';
  if (!/^\d{1,9}$/.test(t) || Number(t) < 1) return { erro: 'Informe um número inteiro a partir de 1.' };
  return { chave: c, inicio: Number(t) };
}
