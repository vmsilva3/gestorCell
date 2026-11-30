import { ErroDominio } from './erros.ts';

export type ResultadoImei =
  | { ok: true; imei: string }
  | { ok: false; codigo: 'IMEI_VAZIO' | 'IMEI_TAMANHO' | 'IMEI_CARACTERE' | 'IMEI_DIGITO'; mensagem: string };

/** Remove espaços, traços, pontos e barras que vêm de etiqueta, planilha ou leitor. */
export function normalizarImei(texto: string): string {
  return texto.replace(/[\s.\-/]/g, '');
}

/** Dígito verificador de Luhn para os 14 primeiros dígitos. */
export function digitoLuhn(catorze: string): number {
  let soma = 0;
  for (let i = 0; i < catorze.length; i++) {
    let d = catorze.charCodeAt(i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    soma += d;
  }
  return (10 - (soma % 10)) % 10;
}

/**
 * Valida um IMEI de 15 dígitos (com dígito verificador de Luhn).
 * O IMEISV (16 dígitos, sem verificador) é rejeitado com mensagem própria:
 * na loja ele aparece quando se copia de *#06# no lugar errado.
 */
export function validarImei(texto: string): ResultadoImei {
  const imei = normalizarImei(texto);
  if (imei.length === 0) return { ok: false, codigo: 'IMEI_VAZIO', mensagem: 'Informe o IMEI.' };
  if (!/^\d+$/.test(imei)) {
    return { ok: false, codigo: 'IMEI_CARACTERE', mensagem: 'O IMEI tem só números.' };
  }
  if (imei.length === 16) {
    return { ok: false, codigo: 'IMEI_TAMANHO', mensagem: 'Esse número tem 16 dígitos (IMEISV). Use o IMEI de 15 dígitos.' };
  }
  if (imei.length !== 15) {
    return { ok: false, codigo: 'IMEI_TAMANHO', mensagem: `O IMEI tem 15 dígitos; este tem ${imei.length}.` };
  }
  if (digitoLuhn(imei.slice(0, 14)) !== imei.charCodeAt(14) - 48) {
    return { ok: false, codigo: 'IMEI_DIGITO', mensagem: 'Esse IMEI não confere. Verifique se algum número foi digitado errado.' };
  }
  return { ok: true, imei };
}

export function exigirImei(texto: string): string {
  const r = validarImei(texto);
  if (!r.ok) throw new ErroDominio(r.codigo, r.mensagem);
  return r.imei;
}

/** TAC: os 8 primeiros dígitos identificam marca e modelo. */
export function tacDoImei(imei: string): string {
  return exigirImei(imei).slice(0, 8);
}

/** Número de série: letras e números, 6 a 20 caracteres, sempre em maiúsculas. */
export function normalizarSerial(texto: string): string {
  const s = texto.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z0-9]{6,20}$/.test(s)) {
    throw new ErroDominio('SERIAL_INVALIDO', 'O número de série tem de 6 a 20 letras e números.');
  }
  return s;
}

/** Formata para leitura humana: 35 412309 551820 7 (como na etiqueta). */
export function formatarImei(imei: string): string {
  const v = exigirImei(imei);
  return `${v.slice(0, 2)} ${v.slice(2, 8)} ${v.slice(8, 14)} ${v.slice(14)}`;
}

/** Aparelho no estoque sem IMEI nem número de série: precisa informar antes de vender. */
export function imeiPendente(a: { imei1: string | null; serial: string | null }): boolean {
  return a.imei1 === null && a.serial === null;
}

/**
 * IMEI ou número de série informado depois (aparelho com IMEI pendente).
 * Um dos dois basta; o IMEI tem de passar no dígito verificador.
 */
export function lerIdentificacao(imei: string, serial: string): { imei1: string | null; serial: string | null } {
  if (imei.trim()) {
    const r = validarImei(imei);
    if (!r.ok) throw new ErroDominio(r.codigo, r.mensagem);
    return { imei1: r.imei, serial: null };
  }
  if (serial.trim()) return { imei1: null, serial: normalizarSerial(serial) };
  throw new ErroDominio('SEM_IDENTIFICADOR', 'Informe o IMEI (ou o número de série, se o aparelho não tiver IMEI).');
}
