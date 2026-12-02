// Maquininhas: o que vem do formulário vira taxas em pontos-base. Puro.
import { ErroDominio, lerPercentual, type PontosBase, type TabelaTaxas } from '@gestorcell/core';

export const MAX_PARCELAS = 21;

export interface DadosMaquininha {
  nome: string;
  debitoBps: PontosBase;
  creditoBps: PontosBase[];
  prazoDebitoDias: number;
  prazoCreditoDias: number;
}

export type ErrosMaquininha = Partial<Record<'nome' | 'debito' | 'parcelas' | 'prazoDebito' | 'prazoCredito', string>> & {
  /** Erro por parcela: índice 0 = 1x. */
  credito?: Record<number, string>;
};

function percentual(texto: string, campo: string): { bps: PontosBase } | { erro: string } {
  try {
    return { bps: lerPercentual(texto, campo) };
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
}

function dias(texto: string): number | null {
  const t = texto.trim();
  return /^\d{1,2}$/.test(t) && Number(t) <= 60 ? Number(t) : null;
}

/** Lê o formulário: nome, débito, quantas parcelas e a taxa de cada uma (credito_1, credito_2, ...). */
export function validarMaquininha(ler: (campo: string) => string): { dados: DadosMaquininha; erros: ErrosMaquininha } {
  const erros: ErrosMaquininha = {};
  const nome = ler('nome').replace(/\s+/g, ' ').trim();
  if (!nome) erros.nome = 'Dê um nome à maquininha, como "Azul" ou "Stone".';
  else if (nome.length > 60) erros.nome = 'Use no máximo 60 caracteres.';

  const deb = percentual(ler('debito'), 'taxa do débito');
  if ('erro' in deb) erros.debito = deb.erro;

  const nTexto = ler('parcelas').trim();
  const n = /^\d{1,2}$/.test(nTexto) ? Number(nTexto) : NaN;
  const creditoBps: PontosBase[] = [];
  if (!(n >= 1 && n <= MAX_PARCELAS)) {
    erros.parcelas = `Escolha de 1 a ${MAX_PARCELAS} parcelas.`;
  } else {
    // taxa preenchida além de "Parcela até": o formulário e a escolha não batem; não grava pela metade
    for (let i = MAX_PARCELAS; i > n; i--) {
      if (ler(`credito_${i}`).trim()) {
        erros.parcelas = `Há taxa preenchida até ${i}x, mas "Parcela até" está em ${n}x. Confira a escolha antes de salvar.`;
        break;
      }
    }
    for (let i = 1; i <= n; i++) {
      const r = percentual(ler(`credito_${i}`), `taxa de ${i}x`);
      if ('erro' in r) (erros.credito ??= {})[i - 1] = r.erro;
      else creditoBps.push(r.bps);
    }
  }
  const prazoDebito = dias(ler('prazoDebito') || '1');
  if (prazoDebito === null) erros.prazoDebito = 'Prazo de 0 a 60 dias.';
  const prazoCredito = dias(ler('prazoCredito') || '30');
  if (prazoCredito === null) erros.prazoCredito = 'Prazo de 0 a 60 dias.';

  return {
    dados: {
      nome,
      debitoBps: 'bps' in deb ? deb.bps : 0,
      creditoBps,
      prazoDebitoDias: prazoDebito ?? 1,
      prazoCreditoDias: prazoCredito ?? 30,
    },
    erros,
  };
}

export function temErros(e: ErrosMaquininha): boolean {
  return Object.keys(e).length > 0;
}

export function tabelaDe(m: { debitoBps: PontosBase; creditoBps: readonly PontosBase[] }): TabelaTaxas {
  return { debitoBps: m.debitoBps, creditoBps: m.creditoBps };
}
