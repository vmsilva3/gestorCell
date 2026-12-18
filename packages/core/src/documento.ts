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

/** CPF: 11 dígitos com os dois dígitos verificadores. Recusa sequências repetidas (111.111.111-11). */
export function cpfValido(texto: string): boolean {
  const d = texto.replace(/\D/g, '');
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export function lerCpf(texto: string): string {
  const d = texto.replace(/\D/g, '');
  if (!cpfValido(d)) throw new ErroDominio('CPF_INVALIDO', 'Confira o CPF: os números não batem.');
  return d;
}

export function formatarCpf(d: string): string {
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d;
}

/**
 * CPF para mostrar fora da loja (link do cliente): só os 6 dígitos do meio,
 * como "***.982.247-**". CNPJ é dado público da empresa e sai como está.
 */
export function mascararCpf(d: string): string {
  const n = d.replace(/\D/g, '');
  return n.length === 11 ? `***.${n.slice(3, 6)}.${n.slice(6, 9)}-**` : d;
}
