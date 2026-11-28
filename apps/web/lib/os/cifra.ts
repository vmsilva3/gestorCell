// AES-256-GCM com chave derivada (HKDF) de um segredo do servidor. Puro (o
// segredo entra como parâmetro), para testar sem variável de ambiente.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';

export function derivarChave(segredo: string): Buffer {
  return Buffer.from(hkdfSync('sha256', segredo, 'gestorcell', 'senha-do-aparelho-da-os', 32));
}

/** "v1.<iv>.<cifra>.<tag>" em base64url. */
export function cifrar(texto: string, chave: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const cifra = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), cifra.toString('base64url'), c.getAuthTag().toString('base64url')].join('.');
}

export function decifrar(guardado: string, chave: Buffer): string {
  const [v, iv, cifra, tag] = guardado.split('.');
  if (v !== 'v1' || !iv || !cifra || !tag) throw new ErroDominio('SENHA_ILEGIVEL', 'Não foi possível ler a senha guardada.');
  try {
    const d = createDecipheriv('aes-256-gcm', chave, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(cifra, 'base64url')), d.final()]).toString('utf8');
  } catch {
    throw new ErroDominio('SENHA_ILEGIVEL', 'Não foi possível ler a senha guardada.');
  }
}
