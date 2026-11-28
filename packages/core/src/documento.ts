import { ErroDominio } from './erros.ts';

/**
 * CNPJ: 12 caracteres (números, ou letras e números no formato alfanumérico
 * da Receita, emitido desde julho de 2026) + 2 dígitos verificadores.
 * Cálculo do dígito: valor de cada caractere = código ASCII − 48 (0–9 valem
 * 0–9, A vale 17 … Z vale 42), pesos de 2 a 9 da direita para a esquerda,
 * módulo 11.
 */
export function normalizarCnpj(texto: string): string {
  return texto.replace(/[\s./-]/g, '').toUpperCase();
}

function digitoCnpj(base: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = base.length - 1; i >= 0; i--) {
    soma += (base.charCodeAt(i) - 48) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** Os dois dígitos verificadores para os 12 primeiros caracteres. */
export function digitosCnpj(doze: string): string {
  const d1 = digitoCnpj(doze);
  const d2 = digitoCnpj(doze + d1);
  return `${d1}${d2}`;
}

export function cnpjValido(texto: string): boolean {
  const c = normalizarCnpj(texto);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c)) return false;
  if (/^(\d)\1{13}$/.test(c)) return false; // 00000000000000, 11111111111111…
  return c.slice(12) === digitosCnpj(c.slice(0, 12));
}

/** Valida e devolve o CNPJ só com letras maiúsculas e números. */
export function exigirCnpj(texto: string): string {
  const c = normalizarCnpj(texto);
  if (!cnpjValido(c)) {
    throw new ErroDominio('CNPJ_INVALIDO', 'CNPJ inválido. Confira os números e letras (14 caracteres).');
  }
  return c;
}

/** 12.ABC.345/01DE-35 */
export function formatarCnpj(cnpj: string): string {
  const c = normalizarCnpj(cnpj);
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}

/**
 * WhatsApp do cliente: só dígitos, com DDD (10 ou 11 dígitos) e, opcional, o
 * 55 do Brasil na frente. Devolve sem o 55: "(11) 98765-4321" → "11987654321".
 */
export function lerWhatsapp(texto: string): string {
  let d = texto.replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (!/^[1-9]\d{9,10}$/.test(d)) {
    throw new ErroDominio('WHATSAPP_INVALIDO', 'Informe o WhatsApp com DDD, como (11) 98765-4321.');
  }
  return d;
}

/** "11987654321" → "(11) 98765-4321". */
export function formatarWhatsapp(d: string): string {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}
