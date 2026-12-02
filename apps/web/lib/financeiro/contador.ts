// Planilha "Exportar para o contador" (protótipo: Financeiro).
import { ROTULO_NATUREZA, type ValorCsv } from '@gestorcell/core';
import type { MovimentoContador } from './dados.ts';

export const CABECALHO_CONTADOR = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Fixa ou variável', 'Pessoa', 'CNPJ', 'Vencimento', 'Entrada', 'Saída'] as const;

/** Uma linha por pagamento ou recebimento; entrada e saída em colunas separadas, e o total no fim. */
export function linhasContador(movs: MovimentoContador[]): ValorCsv[][] {
  let entrada = 0;
  let saida = 0;
  const linhas: ValorCsv[][] = movs.map((m) => {
    if (m.tipo === 'receber') entrada += m.valor; else saida += m.valor;
    return [
      m.data, m.tipo === 'receber' ? 'Recebimento' : 'Pagamento', m.descricao, m.categoria, m.natureza ? ROTULO_NATUREZA[m.natureza] : null,
      m.pessoa, m.documento, m.vencimento, m.tipo === 'receber' ? { centavos: m.valor } : null, m.tipo === 'pagar' ? { centavos: m.valor } : null,
    ];
  });
  return [...linhas, [], ['Total', null, null, null, null, null, null, null, { centavos: entrada }, { centavos: saida }]];
}

export const nomeArquivoContador = (de: string, ate: string) => `financeiro-${de}-a-${ate}.csv`;
