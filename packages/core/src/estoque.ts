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
 * Transições permitidas. A mesma tabela existe no banco (migração 0001 e as
 * que acrescentam linhas, como a 0056) e o teste `estoque.test.ts` confere
 * que as duas não divergem. Baixado → Em revisão é o estorno da baixa: só
 * pela função `estornar_baixa`, com motivo (o banco recusa o UPDATE direto).
 */
export const TRANSICOES: Readonly<Record<StatusItem, readonly StatusItem[]>> = {
  em_revisao: ['disponivel', 'em_conserto', 'baixado'],
  disponivel: ['reservado', 'vendido', 'em_revisao', 'em_conserto', 'baixado'],
  reservado: ['disponivel', 'vendido', 'baixado'],
  em_conserto: ['em_revisao', 'disponivel', 'baixado'],
  vendido: ['devolvido'],
  devolvido: ['em_revisao', 'disponivel', 'baixado'],
  baixado: ['em_revisao'],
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
  if (de === 'baixado' && !motivo?.trim()) {
    throw new ErroDominio('MOTIVO_OBRIGATORIO', 'Diga por que a baixa está sendo estornada.');
  }
}

/**
 * Baixas que o próprio sistema faz quando o aparelho sai da loja de verdade:
 * a troca devolvida ao cliente no cancelamento da venda (0022 e 0031) e a
 * compra de cliente desfeita (0048). Essas não se estornam: o aparelho está
 * com o cliente e o dinheiro já foi acertado. A função do banco
 * `estornar_baixa` (0056) confere os mesmos começos de motivo.
 */
export const INICIO_BAIXA_DO_SISTEMA = ['Devolvido ao cliente:', 'Compra desfeita:'] as const;

export function baixaDoSistema(motivoBaixa: string | null): boolean {
  return INICIO_BAIXA_DO_SISTEMA.some((i) => (motivoBaixa ?? '').startsWith(i));
}

/** Estorno da baixa: só aparelho baixado à mão (ficha ou balanço), com motivo. Volta "Em revisão". */
export function validarEstornoBaixa(status: StatusItem, motivoBaixa: string | null, motivo: string): string {
  if (status !== 'baixado') {
    throw new ErroDominio('APARELHO_NAO_BAIXADO', 'Só aparelho baixado tem a baixa estornada.');
  }
  if (baixaDoSistema(motivoBaixa)) {
    throw new ErroDominio('BAIXA_DO_SISTEMA', 'Esta baixa foi feita pelo sistema: o aparelho voltou ao cliente. Para trazê-lo de volta, faça uma entrada nova.');
  }
  const m = motivo.replace(/\s+/g, ' ').trim().slice(0, 300);
  validarTransicao('baixado', 'em_revisao', m);
  return m;
}
