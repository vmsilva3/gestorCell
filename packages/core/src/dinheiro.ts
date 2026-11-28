import { ErroDominio } from './erros.ts';

/**
 * Todo valor em dinheiro é um inteiro em centavos. Nunca use número com casas
 * decimais para dinheiro: 0,1 + 0,2 não dá 0,3 em ponto flutuante.
 */
export type Centavos = number;

/** Taxas e margens em pontos-base: 1% = 100 bps, 3,15% = 315 bps. */
export type PontosBase = number;

export const BPS_100 = 10_000;

export function garantirCentavos(valor: number, campo = 'valor'): Centavos {
  if (!Number.isSafeInteger(valor)) {
    throw new ErroDominio('DINHEIRO_INVALIDO', `O ${campo} precisa estar em centavos inteiros.`);
  }
  return valor;
}

export function garantirPontosBase(valor: number, campo = 'taxa'): PontosBase {
  if (!Number.isInteger(valor) || valor < 0 || valor >= BPS_100) {
    throw new ErroDominio('TAXA_INVALIDA', `A ${campo} precisa estar entre 0% e 99,99%.`);
  }
  return valor;
}

/** Divisão inteira arredondando metade para cima (valores não negativos). */
function dividirArredondando(numerador: number, divisor: number): number {
  return Math.floor((numerador * 2 + divisor) / (divisor * 2));
}

/** Aplica um percentual em pontos-base, com arredondamento comercial. */
export function percentualDe(valor: Centavos, bps: PontosBase): Centavos {
  garantirCentavos(valor);
  if (!Number.isInteger(bps) || bps < 0) {
    throw new ErroDominio('TAXA_INVALIDA', 'O percentual precisa ser um número inteiro de pontos-base.');
  }
  if (valor < 0) return -percentualDe(-valor, bps);
  return dividirArredondando(valor * bps, BPS_100);
}

/**
 * Lê valores digitados pelo lojista: "1.234,56", "1234,5", "R$ 89", "-10,00".
 * Rejeita mais de duas casas decimais em vez de arredondar escondido.
 */
export function lerReais(texto: string): Centavos {
  const limpo = texto.replace(/R\$/gi, '').replace(/\s/g, '');
  const m = /^(-)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(limpo);
  if (!m) {
    throw new ErroDominio('VALOR_ILEGIVEL', `Não entendi o valor "${texto}". Use o formato 1.234,56.`);
  }
  const inteiros = Number((m[2] ?? '0').replace(/\./g, ''));
  const decimais = Number((m[3] ?? '').padEnd(2, '0'));
  const total = garantirCentavos(inteiros * 100 + decimais);
  return m[1] ? -total : total;
}

/** Formata em reais sem depender do Intl (evita espaço não separável variando por ambiente). */
export function formatarReais(valor: Centavos): string {
  garantirCentavos(valor);
  const negativo = valor < 0;
  const abs = Math.abs(valor);
  const inteiros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimais = (abs % 100).toString().padStart(2, '0');
  return `${negativo ? '-' : ''}R$ ${inteiros},${decimais}`;
}

/**
 * Divide um total proporcionalmente aos pesos, sem perder nem sobrar centavo
 * (método do maior resto). Usado para ratear frete e custos de uma entrada.
 * Com todos os pesos zerados, divide em partes iguais.
 */
export function ratear(total: Centavos, pesos: readonly number[]): Centavos[] {
  garantirCentavos(total, 'total');
  if (total < 0) throw new ErroDominio('RATEIO_NEGATIVO', 'Não é possível ratear um valor negativo.');
  if (pesos.length === 0) {
    if (total === 0) return [];
    throw new ErroDominio('RATEIO_SEM_ITENS', 'Não há itens para ratear o valor.');
  }
  for (const p of pesos) {
    if (!Number.isSafeInteger(p) || p < 0) {
      throw new ErroDominio('RATEIO_PESO_INVALIDO', 'Os pesos do rateio precisam ser inteiros não negativos.');
    }
  }
  const soma = pesos.reduce((a, b) => a + b, 0);
  const base = soma === 0 ? pesos.map(() => 1) : pesos;
  const somaBase = soma === 0 ? pesos.length : soma;

  // BigInt evita estouro em total × peso quando os dois são grandes.
  const partes = base.map((p, i) => {
    const produto = BigInt(total) * BigInt(p);
    const inteiro = produto / BigInt(somaBase);
    return { i, valor: Number(inteiro), resto: produto % BigInt(somaBase) };
  });
  let sobra = total - partes.reduce((a, p) => a + p.valor, 0);
  const ordem = [...partes].sort((a, b) => (a.resto === b.resto ? a.i - b.i : a.resto > b.resto ? -1 : 1));
  for (const p of ordem) {
    if (sobra === 0) break;
    p.valor += 1;
    sobra -= 1;
  }
  return partes.map((p) => p.valor);
}

/** Soma valores em centavos, garantindo que o resultado continua seguro. */
export function somar(valores: readonly Centavos[]): Centavos {
  return garantirCentavos(valores.reduce((a, b) => a + garantirCentavos(b), 0), 'total');
}

/**
 * Percentual digitado ("3,15", "3.15", "3,15%", "12") → pontos-base (315).
 * Até duas casas, de 0% a 99,99%. Recusa em vez de arredondar escondido.
 */
export function lerPercentual(texto: string, campo = 'taxa'): PontosBase {
  const t = texto.replace('%', '').replace(/\s/g, '').replace('.', ',');
  const m = /^(\d{1,2})(?:,(\d{1,2}))?$/.exec(t);
  if (!m) throw new ErroDominio('PERCENTUAL_ILEGIVEL', `Não entendi a ${campo} "${texto}". Use o formato 3,15.`);
  return garantirPontosBase(Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')), campo);
}

/** Pontos-base como texto brasileiro com duas casas: 315 → "3,15". */
export function formatarPercentualBps(bps: PontosBase): string {
  garantirPontosBase(bps);
  return `${Math.floor(bps / 100)},${String(bps % 100).padStart(2, '0')}`;
}
