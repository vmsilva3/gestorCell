// Fotos do aparelho: o que o servidor aceita. Puro.

export const LIMITE_FOTOS = 10;
/** O navegador reduz a foto antes de enviar; isto é o teto que o servidor aceita. */
export const TAMANHO_MAXIMO = 4 * 1024 * 1024;
/** Lado maior da foto reduzida no navegador. */
export const LADO_MAXIMO = 1600;
export const BUCKET_FOTOS = 'fotos';

export type TipoFoto = 'image/jpeg' | 'image/png' | 'image/webp';

const EXTENSAO: Readonly<Record<TipoFoto, string>> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Tipo pelo conteúdo (não pelo nome nem pelo que o navegador diz). */
export function tipoDaImagem(b: Uint8Array): TipoFoto | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image/png';
  if (b.length >= 12 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

export type ProblemaFoto = 'VAZIA' | 'GRANDE' | 'FORMATO';

export const MENSAGEM_FOTO: Readonly<Record<ProblemaFoto | 'LIMITE', string>> = {
  VAZIA: 'Escolha uma foto.',
  GRANDE: 'A foto passou de 4 MB. Tire de novo ou envie uma menor.',
  FORMATO: 'Use foto em JPG, PNG ou WebP.',
  LIMITE: `Até ${LIMITE_FOTOS} fotos por aparelho ou OS. Remova uma para enviar outra.`,
};

export function conferirFoto(b: Uint8Array): { tipo: TipoFoto } | { problema: ProblemaFoto } {
  if (b.length === 0) return { problema: 'VAZIA' };
  if (b.length > TAMANHO_MAXIMO) return { problema: 'GRANDE' };
  const tipo = tipoDaImagem(b);
  return tipo ? { tipo } : { problema: 'FORMATO' };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** De quem é a foto: um aparelho do estoque ou uma OS da assistência. */
export type AlvoFoto = 'aparelho' | 'os';

/** Caminho no bucket: sempre começa pela empresa (regra 12). */
export function caminhoFoto(empresaId: string, itemId: string, fotoId: string, tipo: TipoFoto, alvo: AlvoFoto = 'aparelho'): string {
  for (const v of [empresaId, itemId, fotoId]) if (!UUID.test(v)) throw new Error(`id inválido no caminho da foto: ${v}`);
  return `${empresaId}/${alvo}/${itemId}/${fotoId}.${EXTENSAO[tipo]}`;
}

/** Tamanho da foto reduzida mantendo a proporção. */
export function medidaReduzida(largura: number, altura: number, lado = LADO_MAXIMO): { largura: number; altura: number } {
  const maior = Math.max(largura, altura);
  if (maior <= lado) return { largura, altura };
  const f = lado / maior;
  return { largura: Math.round(largura * f), altura: Math.round(altura * f) };
}
