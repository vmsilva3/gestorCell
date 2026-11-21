import { ErroDominio } from './erros.ts';

/** Situação de um aparelho controlado por IMEI ou número de série. */
export const STATUS_ITEM = ['em_revisao', 'disponivel', 'reservado', 'em_conserto', 'vendido', 'devolvido', 'baixado'] as const;
export type StatusItem = (typeof STATUS_ITEM)[number];

export const ROTULO_STATUS: Readonly<Record<StatusItem, string>> = {
  em_revisao: 'Em revisão',
  disponivel: 'Disponível',
  reservado: 'Reservado',
  em_conserto: 'Em conserto',
  vendido: 'Vendido',
  devolvido: 'Devolvido',
  baixado: 'Baixado',
};

/**
 * Aparelhos que estão fisicamente sob responsabilidade da loja. Um IMEI só
 * pode aparecer uma vez entre eles; fora deles (vendido, baixado) o mesmo
 * aparelho pode voltar, por exemplo numa troca.
 */
export const STATUS_EM_ESTOQUE: readonly StatusItem[] = ['em_revisao', 'disponivel', 'reservado', 'em_conserto', 'devolvido'];

/**
 * Transições permitidas. A mesma tabela existe no banco (migração 0001) e o
 * teste `estoque.test.ts` confere que as duas não divergem.
 */
export const TRANSICOES: Readonly<Record<StatusItem, readonly StatusItem[]>> = {
  em_revisao: ['disponivel', 'em_conserto', 'baixado'],
  disponivel: ['reservado', 'vendido', 'em_revisao', 'em_conserto', 'baixado'],
  reservado: ['disponivel', 'vendido', 'baixado'],
  em_conserto: ['em_revisao', 'disponivel', 'baixado'],
  vendido: ['devolvido'],
  devolvido: ['em_revisao', 'disponivel', 'baixado'],
  baixado: [],
};

export const MOTIVOS_BAIXA_PADRAO = ['Balanço', 'Perda', 'Roubo', 'Uso interno', 'Devolução ao fornecedor'] as const;

export function estaEmEstoque(status: StatusItem): boolean {
  return STATUS_EM_ESTOQUE.includes(status);
}

export function podeTransicionar(de: StatusItem, para: StatusItem): boolean {
  return TRANSICOES[de].includes(para);
}

/** Valida uma mudança de status. Baixa sempre exige motivo. */
export function validarTransicao(de: StatusItem, para: StatusItem, motivo?: string): void {
  if (de === para) return;
  if (!podeTransicionar(de, para)) {
    throw new ErroDominio(
      'TRANSICAO_INVALIDA',
      `Um aparelho "${ROTULO_STATUS[de]}" não pode passar para "${ROTULO_STATUS[para]}".`,
    );
  }
  if (para === 'baixado' && !motivo?.trim()) {
    throw new ErroDominio('BAIXA_SEM_MOTIVO', 'Informe o motivo da baixa.');
  }
}
