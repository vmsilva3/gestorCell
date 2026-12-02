import { ErroDominio } from './erros.ts';

/** Status da OS no quadro (especificação 4.4). */
export const STATUS_OS = ['orcamento', 'aguardando_aprovacao', 'aguardando_peca', 'em_reparo', 'pronto', 'entregue', 'sem_conserto', 'cancelada'] as const;
export type StatusOs = (typeof STATUS_OS)[number];
export const ROTULO_STATUS_OS: Readonly<Record<StatusOs, string>> = {
  orcamento: 'Orçamento',
  aguardando_aprovacao: 'Aguardando aprovação',
  aguardando_peca: 'Aguardando peça',
  em_reparo: 'Em reparo',
  pronto: 'Pronto',
  entregue: 'Entregue',
  sem_conserto: 'Sem conserto',
  cancelada: 'Cancelada',
};

export const TIPOS_OS = ['nova', 'garantia'] as const;
export type TipoOs = (typeof TIPOS_OS)[number];

/** Como o aparelho chegou: o técnico confere na frente do cliente. */
export const CHECKLIST_ENTRADA_OS = [
  { chave: 'liga', rotulo: 'Liga' },
  { chave: 'tela', rotulo: 'Tela sem trincas' },
  { chave: 'toque', rotulo: 'Toque funcionando' },
  { chave: 'cameras', rotulo: 'Câmeras' },
  { chave: 'audio', rotulo: 'Áudio e microfone' },
  { chave: 'carrega', rotulo: 'Carrega' },
  { chave: 'biometria', rotulo: 'Face ID ou digital' },
  { chave: 'sinal', rotulo: 'Sinal e Wi-Fi' },
  { chave: 'molhado', rotulo: 'Sem sinal de líquido' },
] as const;
export type ChaveChecklistOs = (typeof CHECKLIST_ENTRADA_OS)[number]['chave'];
/** ok, com problema ou não deu para testar (aparelho que não liga). */
export type EstadoChecklistOs = 'ok' | 'problema' | 'nao_testado';
export type ChecklistOs = Record<ChaveChecklistOs, EstadoChecklistOs>;

export function lerChecklistOs(bruto: unknown): ChecklistOs {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  return Object.fromEntries(CHECKLIST_ENTRADA_OS.map((i) => {
    const v = o[i.chave];
    return [i.chave, v === 'ok' || v === 'problema' ? v : 'nao_testado'];
  })) as ChecklistOs;
}

export const TIPOS_SENHA = ['nenhuma', 'senha', 'padrao'] as const;
export type TipoSenha = (typeof TIPOS_SENHA)[number];

/**
 * Desenho de desbloqueio como sequência dos pontos 1 a 9 (grade 3 × 3, da
 * esquerda para a direita, de cima para baixo): "1-4-7-8-9". Sem repetir
 * ponto, de 4 a 9 pontos (o mínimo do Android).
 */
export function lerPadrao(texto: string): string {
  const pontos = texto.replace(/[^1-9]/g, '').split('');
  if (pontos.length < 4 || pontos.length > 9 || new Set(pontos).size !== pontos.length) {
    throw new ErroDominio('PADRAO_INVALIDO', 'Desenho com 4 a 9 pontos, sem repetir, numerados de 1 a 9 (ex.: 1-4-7-8-9).');
  }
  return pontos.join('-');
}

/** Termo do comprovante de entrada: o cliente vê e aceita o risco do reparo. */
export function termoEntradaOs(d: { loja: string; risco: string | null; diasRetirada: number }): string[] {
  return [
    `O aparelho fica na ${d.loja} para avaliação e conserto. O orçamento é passado ao cliente antes de qualquer reparo.`,
    d.risco?.trim()
      ? `Risco do reparo informado ao cliente: ${d.risco.trim()}`
      : 'Todo reparo tem risco de o aparelho apresentar outros defeitos que já existiam e não apareciam antes da abertura.',
    'A loja não se responsabiliza por dados, chips e cartões de memória: faça backup antes de deixar o aparelho.',
    `Aparelho não retirado em até ${d.diasRetirada} dias depois do aviso de pronto pode ser considerado abandonado, conforme a lei.`,
  ];
}

/**
 * Mudanças de situação feitas no quadro. "Entregue" não está aqui: só sai
 * por Entregar e faturar (ou devolver sem conserto). Mantida igual à tabela
 * os_transicao do banco (há teste).
 */
export const TRANSICOES_OS: Readonly<Record<StatusOs, readonly StatusOs[]>> = {
  orcamento: ['aguardando_aprovacao', 'em_reparo', 'sem_conserto'],
  aguardando_aprovacao: ['orcamento', 'aguardando_peca', 'em_reparo', 'sem_conserto'],
  aguardando_peca: ['em_reparo', 'sem_conserto'],
  em_reparo: ['aguardando_peca', 'pronto', 'sem_conserto'],
  pronto: ['em_reparo'],
  entregue: [],
  sem_conserto: ['orcamento'],
  // cancelada só pela função cancelar_os (com motivo), como entregue pela entrega
  cancelada: [],
};

export function podeMudarOs(de: StatusOs, para: StatusOs): boolean {
  return TRANSICOES_OS[de].includes(para);
}

/** Situação que não muda mais: entregue (garantia abre OS nova) ou cancelada. */
export function osEncerrada(status: StatusOs): boolean {
  return status === 'entregue' || status === 'cancelada';
}

/**
 * Pode cancelar a OS? Não entregue nem já cancelada, e sem sinal guardado
 * (a loja devolve o sinal antes, para o caixa não ficar com dinheiro sem dono).
 * Devolve o motivo do bloqueio, ou null quando pode.
 */
export function bloqueioDoCancelamento(status: StatusOs, temSinal: boolean): string | null {
  if (status === 'entregue') return 'OS entregue não se cancela; abra um retorno em garantia.';
  if (status === 'cancelada') return 'Esta OS já foi cancelada.';
  if (temSinal) return 'Devolva o sinal ao cliente antes de cancelar a OS.';
  return null;
}

/** Motivo do cancelamento: obrigatório, até 300 caracteres, sem espaços sobrando. */
export function lerMotivoCancelamento(texto: string): string {
  const motivo = texto.replace(/\s+/g, ' ').trim();
  if (!motivo) throw new ErroDominio('MOTIVO_OBRIGATORIO', 'Diga por que a OS foi cancelada.');
  if (motivo.length > 300) throw new ErroDominio('MOTIVO_LONGO', 'Use até 300 caracteres no motivo.');
  return motivo;
}

/** Colunas do quadro: as abertas, na ordem do trabalho. */
export const COLUNAS_QUADRO: readonly StatusOs[] = ['orcamento', 'aguardando_aprovacao', 'aguardando_peca', 'em_reparo', 'pronto', 'sem_conserto'];
