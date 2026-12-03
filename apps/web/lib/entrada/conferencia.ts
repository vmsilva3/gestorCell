import type { LinhaImportada, ResultadoImportacao } from '@/lib/importacao/aparelhos.ts';

/** Situação de cada linha da planilha no passo "2. Conferência" do importador. */
export type SituacaoConferencia = 'ok' | 'pendente' | 'revisar' | 'repetido' | 'fora';

export const ROTULO_CONFERENCIA: Readonly<Record<SituacaoConferencia, string>> = {
  ok: 'ok',
  pendente: 'IMEI pendente',
  revisar: 'Revisar',
  repetido: 'IMEI repetido',
  fora: 'Fica de fora',
};

export interface LinhaConferencia {
  /** Linha na planilha (1 = primeira linha do arquivo). */
  origem: number;
  situacao: SituacaoConferencia;
  /** Só nas linhas que entram na entrada (ok, pendente e revisar). */
  importada: LinhaImportada | null;
}

/**
 * Junta, na ordem da planilha, o que entra (ok; IMEI pendente; "Revisar" quando
 * falta escolher o modelo) e o que não entra (IMEI repetido na própria planilha;
 * linha sem IMEI e sem modelo reconhecido, como total ou subtítulo).
 */
export function linhasDaConferencia(r: ResultadoImportacao): LinhaConferencia[] {
  const todas: LinhaConferencia[] = r.linhas.map((l) => ({
    origem: l.origem,
    importada: l,
    situacao: !l.linha.modeloId ? 'revisar' : !l.linha.imei.trim() && !l.linha.serial.trim() ? 'pendente' : 'ok',
  }));
  for (const origem of r.repetidas) todas.push({ origem, situacao: 'repetido', importada: null });
  for (const origem of r.semIdentificacao) todas.push({ origem, situacao: 'fora', importada: null });
  return todas.sort((a, b) => a.origem - b.origem);
}

/** Quantas linhas precisam de atenção antes de importar (modelo a escolher ou IMEI repetido). */
export function linhasComAtencao(linhas: readonly LinhaConferencia[]): number {
  return linhas.filter((l) => l.situacao === 'revisar' || l.situacao === 'repetido').length;
}
