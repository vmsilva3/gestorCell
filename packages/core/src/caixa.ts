import { type Centavos, formatarReais, garantirCentavos } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/** Formas de pagamento que passam pelo caixa. Crediário e troca chegam com as suas etapas. */
export const FORMAS_PAGAMENTO = ['dinheiro', 'pix', 'debito', 'credito'] as const;
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number];
export const ROTULO_FORMA: Readonly<Record<FormaPagamento, string>> = {
  dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito',
};

export const TIPOS_MOVIMENTO_CAIXA = ['abertura', 'suprimento', 'sangria', 'venda', 'estorno', 'sinal', 'recebimento', 'compra', 'compra_desfeita'] as const;
export type TipoMovimentoCaixa = (typeof TIPOS_MOVIMENTO_CAIXA)[number];
export const ROTULO_MOVIMENTO_CAIXA: Readonly<Record<TipoMovimentoCaixa, string>> = {
  abertura: 'Abertura (troco)', suprimento: 'Suprimento', sangria: 'Sangria', venda: 'Venda', estorno: 'Estorno', sinal: 'Sinal de OS', recebimento: 'Recebimento de crediário',
  compra: 'Compra de aparelho usado', compra_desfeita: 'Compra desfeita',
};

export interface MovimentoCaixa {
  tipo: TipoMovimentoCaixa;
  forma: FormaPagamento;
  /** Sempre positivo; o tipo diz se entra ou sai. */
  valor: Centavos;
}

/** Sangria, estorno e compra de aparelho usado tiram do caixa; o resto põe (a compra desfeita devolve). */
export function sinalDoMovimento(tipo: TipoMovimentoCaixa): 1 | -1 {
  return tipo === 'sangria' || tipo === 'estorno' || tipo === 'compra' ? -1 : 1;
}

export type PorForma = Record<FormaPagamento, Centavos>;

export function zeradoPorForma(): PorForma {
  return { dinheiro: 0, pix: 0, debito: 0, credito: 0 };
}

/** Quanto deve haver em cada forma, pelos movimentos do caixa. */
export function esperadoDoCaixa(movimentos: readonly MovimentoCaixa[]): PorForma {
  const r = zeradoPorForma();
  for (const m of movimentos) {
    garantirCentavos(m.valor);
    if (m.valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'Movimento de caixa precisa ser maior que zero.');
    r[m.forma] += sinalDoMovimento(m.tipo) * m.valor;
  }
  return r;
}

export interface ValorForaDoSaldo { pix: Centavos; dinheiro: Centavos; total: Centavos }

/**
 * Quanto do caixa aberto ainda vai entrar no saldo das contas quando ele fechar:
 * o Pix e o dinheiro das vendas e recebimentos, já sem estornos e compras. Segue
 * a conta de `caixa_lancar_nas_contas` (banco): troco, suprimento e sangria ficam
 * de fora, e o cartão não passa pelo saldo no fechamento.
 */
export function foraDoSaldo(movimentos: readonly MovimentoCaixa[]): ValorForaDoSaldo {
  const { pix, dinheiro } = esperadoDoCaixa(movimentos.filter((m) => m.tipo !== 'abertura' && m.tipo !== 'suprimento' && m.tipo !== 'sangria'));
  return { pix, dinheiro, total: pix + dinheiro };
}

/** "R$ 300,00 em Pix no caixa aberto"; com as duas formas, o total e quanto é de cada. Nada a entrar: null. */
export function textoForaDoSaldo(v: ValorForaDoSaldo): string | null {
  if (v.total <= 0) return null;
  if (v.dinheiro === 0) return `${formatarReais(v.total)} em Pix no caixa aberto`;
  if (v.pix === 0) return `${formatarReais(v.total)} em dinheiro no caixa aberto`;
  return `${formatarReais(v.total)} no caixa aberto (Pix ${formatarReais(v.pix)} e dinheiro ${formatarReais(v.dinheiro)})`;
}

export interface Conferencia {
  esperado: PorForma;
  contado: PorForma;
  /** contado − esperado em cada forma (positivo = sobrou, negativo = faltou). */
  diferenca: PorForma;
  /** Soma das diferenças. */
  total: Centavos;
  /** Qualquer forma com diferença exige motivo no fechamento. */
  precisaMotivo: boolean;
}

/** Compara o contado com o esperado. Forma não informada conta como o esperado (nada a conferir). */
export function conferirFechamento(esperado: PorForma, contado: Partial<PorForma>): Conferencia {
  const c = zeradoPorForma();
  const d = zeradoPorForma();
  let total = 0;
  let precisaMotivo = false;
  for (const f of FORMAS_PAGAMENTO) {
    const v = contado[f] ?? esperado[f];
    garantirCentavos(v);
    if (v < 0) throw new ErroDominio('VALOR_NEGATIVO', 'O valor contado não pode ser negativo.');
    c[f] = v;
    d[f] = v - esperado[f];
    total += d[f];
    if (d[f] !== 0) precisaMotivo = true;
  }
  return { esperado: { ...esperado }, contado: c, diferenca: d, total, precisaMotivo };
}

/** Sangria não pode tirar mais dinheiro do que há na gaveta. */
export function conferirSangria(valor: Centavos, dinheiroNoCaixa: Centavos): void {
  garantirCentavos(valor);
  if (valor <= 0) throw new ErroDominio('VALOR_INVALIDO', 'Informe um valor maior que zero.');
  if (valor > dinheiroNoCaixa) {
    throw new ErroDominio('SANGRIA_MAIOR_QUE_CAIXA', 'Não há esse valor em dinheiro no caixa. Confira o valor da sangria.');
  }
}

export interface TotaisDoDinheiro {
  /** Tudo que pôs dinheiro na gaveta (troco, suprimento, vendas, sinais, recebimentos, compra desfeita). */
  entradas: Centavos;
  /** Tudo que tirou dinheiro da gaveta (sangria, estorno, compra de usado). */
  saidas: Centavos;
  /** "1 sangria · 2 estornos", na ordem dos tipos; vazio sem saída. */
  rotuloSaidas: string;
}

const ROTULO_SAIDA: Partial<Record<TipoMovimentoCaixa, [string, string]>> = {
  sangria: ['sangria', 'sangrias'], estorno: ['estorno', 'estornos'], compra: ['compra de usado', 'compras de usado'],
};

/** Entradas e saídas de dinheiro do caixa (os cartões do topo). entradas − saidas = esperado em dinheiro. */
export function totaisDoDinheiro(movimentos: readonly MovimentoCaixa[]): TotaisDoDinheiro {
  let entradas = 0;
  let saidas = 0;
  const qtd = new Map<TipoMovimentoCaixa, number>();
  for (const m of movimentos) {
    if (m.forma !== 'dinheiro') continue;
    garantirCentavos(m.valor);
    if (sinalDoMovimento(m.tipo) > 0) entradas += m.valor;
    else {
      saidas += m.valor;
      qtd.set(m.tipo, (qtd.get(m.tipo) ?? 0) + 1);
    }
  }
  const rotuloSaidas = TIPOS_MOVIMENTO_CAIXA.filter((t) => qtd.has(t))
    .map((t) => { const n = qtd.get(t)!; const [um, varios] = ROTULO_SAIDA[t] ?? [t, t]; return `${n} ${n === 1 ? um : varios}`; })
    .join(' · ');
  return { entradas, saidas, rotuloSaidas };
}

export interface DadosResumoFechamento {
  loja: string;
  /** "21/11/2026 09:02" */
  abertoEm: string;
  fechadoEm: string;
  fechadoPor: string | null;
  vendas: { quantidade: number; total: Centavos };
  conferencia: Pick<Conferencia, 'esperado' | 'contado' | 'total'>;
  totais: TotaisDoDinheiro;
  motivo: string | null;
}

function diferencaEmTexto(d: Centavos): string {
  return d === 0 ? 'confere' : `${d > 0 ? 'sobrou' : 'faltou'} ${formatarReais(Math.abs(d))}`;
}

/** Mensagem do fechamento para o dono no WhatsApp. Só mostra as formas que tiveram movimento (dinheiro sempre). */
export function textoResumoFechamento(r: DadosResumoFechamento): string {
  const c = r.conferencia;
  const linhas = [
    `*Fechamento do caixa · ${r.loja}*`,
    `Aberto em ${r.abertoEm} · fechado em ${r.fechadoEm}${r.fechadoPor ? ` por ${r.fechadoPor}` : ''}`,
    '',
    `Vendas: ${formatarReais(r.vendas.total)} (${r.vendas.quantidade} ${r.vendas.quantidade === 1 ? 'venda' : 'vendas'})`,
    `Entradas em dinheiro: ${formatarReais(r.totais.entradas)}`,
    `Saídas em dinheiro: ${formatarReais(r.totais.saidas)}${r.totais.rotuloSaidas ? ` (${r.totais.rotuloSaidas})` : ''}`,
    '',
  ];
  for (const f of FORMAS_PAGAMENTO) {
    if (f !== 'dinheiro' && c.esperado[f] === 0 && c.contado[f] === 0) continue;
    const d = c.contado[f] - c.esperado[f];
    linhas.push(`${ROTULO_FORMA[f]}: esperado ${formatarReais(c.esperado[f])}, ${f === 'dinheiro' ? 'contado' : 'conferido'} ${formatarReais(c.contado[f])} · ${diferencaEmTexto(d)}`);
  }
  linhas.push('', c.total === 0 ? 'Fechou sem diferença.' : `Diferença: ${c.total > 0 ? '+' : '−'}${formatarReais(Math.abs(c.total))}${r.motivo ? ` · motivo: ${r.motivo}` : ''}`);
  return linhas.join('\n');
}

/** A partir de quantas horas aberto o caixa provavelmente foi esquecido. */
export const AVISO_CAIXA_ABERTO_HORAS = 24;

/** Caixa aberto há mais de 24 horas: mistura o dinheiro de dias diferentes num fechamento só. */
export function caixaEsquecido(abertoEm: Date, agora: Date = new Date()): boolean {
  return agora.getTime() - abertoEm.getTime() > AVISO_CAIXA_ABERTO_HORAS * 3_600_000;
}
