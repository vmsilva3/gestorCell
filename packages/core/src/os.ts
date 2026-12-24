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
  { chave: 'botoes', rotulo: 'Botões' },
  { chave: 'carcaca', rotulo: 'Carcaça sem amassado' },
] as const;
export type ChaveChecklistOs = (typeof CHECKLIST_ENTRADA_OS)[number]['chave'];
/** ok, com problema ou não deu para testar (aparelho que não liga). */
export type EstadoChecklistOs = 'ok' | 'problema' | 'nao_testado';
/** Item do checklist da loja → estado. */
export type ChecklistOs = Record<string, EstadoChecklistOs>;

/** Lê o checklist da OS com os itens dados (os ativos, ao gravar; o checklist inteiro, ao mostrar). */
export function lerChecklistOs(bruto: unknown, itens: readonly { chave: string }[] = CHECKLIST_ENTRADA_OS): ChecklistOs {
  const o = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>;
  return Object.fromEntries(itens.map((i) => {
    const v = o[i.chave];
    return [i.chave, v === 'ok' || v === 'problema' ? v : 'nao_testado'];
  }));
}

/** Toque na pílula do checklist: Não testado → Ok → Problema → Não testado. */
export function proximoEstadoChecklist(e: EstadoChecklistOs): EstadoChecklistOs {
  return e === 'nao_testado' ? 'ok' : e === 'ok' ? 'problema' : 'nao_testado';
}

/** Resumo do checklist em uma linha (painel do quadro): só o que foi testado. */
export function resumoChecklistOs(c: ChecklistOs, itens: readonly { chave: string; rotulo: string }[] = CHECKLIST_ENTRADA_OS): string {
  const partes = itens.filter((i) => c[i.chave] === 'ok' || c[i.chave] === 'problema')
    .map((i) => `${i.rotulo}: ${c[i.chave] === 'ok' ? 'ok' : 'problema'}`);
  return partes.length ? partes.join(' · ') : 'Nada testado na entrada.';
}

/** Riscos mais comuns, em pílulas; "Sem risco" não combina com os outros. */
export const RISCOS_OS = ['Sem risco', 'Pode perder Face ID', 'Pode perder True Tone', 'Aparelho já aberto antes', 'Oxidação: pode piorar'] as const;
export const SEM_RISCO_OS = 'Sem risco';

/**
 * Junta as pílulas marcadas e o texto livre no risco que vai para o
 * comprovante (até 500 caracteres). Nada marcado nem escrito: null (o
 * comprovante usa o texto padrão).
 */
export function montarRiscoOs(marcados: readonly string[], texto: string): string | null {
  let pilulas = RISCOS_OS.filter((r) => marcados.includes(r)) as string[];
  if (pilulas.length > 1) pilulas = pilulas.filter((r) => r !== SEM_RISCO_OS);
  const livre = texto.replace(/\s+/g, ' ').trim();
  const partes = [...pilulas, ...(livre ? [livre] : [])];
  if (partes.length === 0) return null;
  const junto = partes.join('. ').replace(/\.\./g, '.');
  return (/[.!?]$/.test(junto) ? junto : `${junto}.`).slice(0, 500);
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

/**
 * Colunas do quadro (protótipo, tela 4): quatro etapas que juntam as
 * situações abertas. "Aguardando peça" fica em Em reparo; o prazo do cartão diz.
 */
export const COLUNAS_QUADRO = [
  { chave: 'recebido', titulo: 'Recebido', status: ['orcamento'] },
  { chave: 'orcamento', titulo: 'Orçamento', status: ['aguardando_aprovacao'] },
  { chave: 'reparo', titulo: 'Em reparo', status: ['em_reparo', 'aguardando_peca'] },
  { chave: 'pronto', titulo: 'Pronto', status: ['pronto'] },
] as const satisfies readonly { chave: string; titulo: string; status: readonly StatusOs[] }[];
export type ColunaQuadro = (typeof COLUNAS_QUADRO)[number]['chave'];

/** Coluna da OS no quadro; null para as que não ficam nele (entregue, sem conserto, cancelada). */
export function colunaDaOs(status: StatusOs): ColunaQuadro | null {
  return COLUNAS_QUADRO.find((c) => (c.status as readonly StatusOs[]).includes(status))?.chave ?? null;
}

function diasEntreDatas(de: string, ate: string): number {
  const d = (x: string) => Date.UTC(Number(x.slice(0, 4)), Number(x.slice(5, 7)) - 1, Number(x.slice(8, 10)));
  return Math.round((d(ate) - d(de)) / 86_400_000);
}
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dias = (n: number) => (n === 1 ? '1 dia' : `${n} dias`);

export type TomPrazoOs = 'neutro' | 'atencao' | 'alerta' | 'ok';

/**
 * O que o cartão do quadro diz sobre o tempo: quanto o cliente demora para
 * aprovar, há quanto a peça não chega, se a entrega é hoje ou atrasou.
 * `desde`: dia da última mudança de situação; datas em AAAA-MM-DD.
 */
export function prazoDaOs(o: { status: StatusOs; previsao: string | null; desde: string }, hoje: string): { texto: string; tom: TomPrazoOs } {
  const parado = Math.max(0, diasEntreDatas(o.desde, hoje));
  switch (o.status) {
    case 'aguardando_aprovacao':
      return parado === 0 ? { texto: 'Aguardando cliente desde hoje', tom: 'neutro' }
        : { texto: `Aguardando cliente há ${dias(parado)}`, tom: parado >= 2 ? 'alerta' : 'atencao' };
    case 'aguardando_peca':
      return { texto: parado === 0 ? 'Aguardando peça' : `Aguardando peça há ${dias(parado)}`, tom: 'atencao' };
    case 'pronto':
      return parado === 0 ? { texto: 'Pronto · avisar cliente', tom: 'ok' }
        : { texto: `Pronto há ${dias(parado)} · cliente não retirou`, tom: parado >= 7 ? 'alerta' : 'atencao' };
    case 'sem_conserto':
      return { texto: 'Sem conserto · devolver ao cliente', tom: 'atencao' };
    case 'orcamento':
    case 'em_reparo': {
      if (!o.previsao) return { texto: o.status === 'orcamento' ? 'Fazer o orçamento' : 'Sem previsão de entrega', tom: 'neutro' };
      const falta = diasEntreDatas(hoje, o.previsao);
      if (falta < 0) return { texto: `Atrasada desde ${ddmm(o.previsao)}`, tom: 'alerta' };
      if (falta === 0) return { texto: 'Entrega hoje', tom: 'ok' };
      if (falta === 1) return { texto: 'Entrega amanhã', tom: 'neutro' };
      return { texto: `Entrega ${ddmm(o.previsao)}`, tom: 'neutro' };
    }
    default:
      return { texto: ROTULO_STATUS_OS[o.status], tom: 'neutro' };
  }
}

/**
 * Mudanças que a pessoa escolhe na tela. Sai "Aguardando aprovação" a partir
 * de Orçamento: a OS só chega lá por "Enviar para o cliente aprovar", senão o
 * cliente fica com um link sem orçamento.
 */
export function mudancasOsNaTela(de: StatusOs): StatusOs[] {
  return TRANSICOES_OS[de].filter((para) => para !== 'aguardando_aprovacao');
}

/** "Outra etapa": o que sobra depois do botão da próxima etapa. */
export function outrasEtapasOs(de: StatusOs): StatusOs[] {
  const proxima = etapaSeguinteOs(de);
  return mudancasOsNaTela(de).filter((para) => proxima?.tipo !== 'mover' || proxima.para !== para);
}

export interface PerguntaOs { titulo: string; texto: string; confirmar: string }

/**
 * Pergunta antes da mudança que o Desfazer não conserta: grava aprovação,
 * derruba o envio ao cliente ou não tem caminho direto de volta. null: muda na hora.
 */
export function perguntaAntesDeMudarOs(de: StatusOs, para: StatusOs, numero: string): PerguntaOs | null {
  if (!podeMudarOs(de, para)) return null;
  if (para === 'sem_conserto') {
    return {
      titulo: `Marcar ${numero} como Sem conserto?`,
      texto: de === 'orcamento' ? 'Ela sai do quadro. Para retomar, volte para Orçamento pela ficha.'
        : `Ela sai do quadro e não volta direto para ${ROTULO_STATUS_OS[de]}.`,
      confirmar: 'Marcar sem conserto',
    };
  }
  if (de === 'aguardando_aprovacao' && para === 'orcamento') {
    return {
      titulo: `Voltar ${numero} para Orçamento?`,
      texto: 'O orçamento enviado deixa de valer e o cliente não consegue mais aprovar pelo link. Depois de mexer, envie de novo.',
      confirmar: 'Voltar para Orçamento',
    };
  }
  if (de === 'aguardando_aprovacao') {
    return {
      titulo: 'O cliente aprovou o orçamento?',
      texto: `${numero} vai para ${ROTULO_STATUS_OS[para]} e o orçamento enviado fica gravado como aprovado. Não dá para desfazer.`,
      confirmar: 'Sim, aprovou',
    };
  }
  if (de === 'orcamento') {
    return {
      titulo: 'Começar sem o cliente aprovar?',
      texto: `${numero} vai para ${ROTULO_STATUS_OS[para]} sem orçamento aprovado e não volta direto para Orçamento.`,
      confirmar: 'Começar o reparo',
    };
  }
  return null;
}

/** O aviso oferece Desfazer? Só quando voltar deixa a OS como estava. */
export function podeDesfazerOs(de: StatusOs, para: StatusOs): boolean {
  return podeMudarOs(para, de) && perguntaAntesDeMudarOs(de, para, '') === null;
}

/**
 * Próxima etapa, no cartão e no painel do quadro. Só avança direto o que não pede
 * mais nada (peça chegou, reparo pronto); o resto abre a ficha no lugar
 * certo (orçamento, entrega).
 */
export type EtapaSeguinteOs =
  | { tipo: 'mover'; para: StatusOs; rotulo: string }
  | { tipo: 'ficha'; ancora: string; rotulo: string };

export function etapaSeguinteOs(status: StatusOs): EtapaSeguinteOs | null {
  switch (status) {
    case 'orcamento': return { tipo: 'ficha', ancora: 't-orcamento-os', rotulo: 'Fazer orçamento' };
    case 'aguardando_aprovacao': return { tipo: 'ficha', ancora: 't-orcamento-os', rotulo: 'Ver orçamento' };
    case 'aguardando_peca': return { tipo: 'mover', para: 'em_reparo', rotulo: 'Peça chegou' };
    case 'em_reparo': return { tipo: 'mover', para: 'pronto', rotulo: 'Reparo pronto' };
    case 'pronto': return { tipo: 'ficha', ancora: 't-entregar-os', rotulo: 'Entregar' };
    case 'sem_conserto': return { tipo: 'ficha', ancora: 't-entregar-os', rotulo: 'Devolver ao cliente' };
    default: return null;
  }
}
