import { garantirCentavos, percentualDe, type Centavos, type PontosBase } from './dinheiro.ts';
import { ErroDominio } from './erros.ts';

/**
 * Pix "copia e cola" estático com valor (padrão EMV do Banco Central). Sem
 * integração bancária: o cliente cola no app do banco e paga para a chave da
 * loja; a loja confere o comprovante e registra o sinal.
 */
function campo(id: string, valor: string): string {
  return id + String(valor.length).padStart(2, '0') + valor;
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), como pede o padrão do Pix. */
export function crc16Pix(texto: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Sem acento, maiúsculo e só caracteres aceitos, cortado no tamanho do campo. */
function limpar(texto: string, max: number): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .-]/g, '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, max);
}

export interface ChavePix { chave: string; nome: string; cidade: string }

/** Confere a chave Pix digitada (CPF, CNPJ, telefone, e-mail ou chave aleatória). */
export function lerChavePix(texto: string): string {
  const t = texto.trim();
  if (!t) throw new ErroDominio('PIX_CHAVE_VAZIA', 'Informe a chave Pix da loja.');
  const digitos = t.replace(/[.\-/()\s]/g, '');
  if (/^\d{11}$/.test(digitos) || /^\d{14}$/.test(digitos)) return digitos;
  if (/^\+?\d{12,13}$/.test(digitos)) return digitos.startsWith('+') ? digitos : `+${digitos}`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) && t.length <= 77) return t.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) return t.toLowerCase();
  throw new ErroDominio('PIX_CHAVE_INVALIDA', 'Chave Pix inválida. Use CPF, CNPJ, telefone com DDD (+55), e-mail ou a chave aleatória.');
}

export function pixCopiaECola(d: ChavePix & { valor: Centavos; identificador: string }): string {
  garantirCentavos(d.valor, 'valor do Pix');
  if (d.valor <= 0) throw new ErroDominio('PIX_VALOR_INVALIDO', 'O valor do Pix precisa ser maior que zero.');
  const nome = limpar(d.nome, 25) || 'LOJA';
  const cidade = limpar(d.cidade, 15) || 'BRASIL';
  const txid = d.identificador.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', d.chave);
  const valor = `${Math.floor(d.valor / 100)}.${String(d.valor % 100).padStart(2, '0')}`;
  const corpo = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986') + campo('54', valor)
    + campo('58', 'BR') + campo('59', nome) + campo('60', cidade) + campo('62', campo('05', txid)) + '6304';
  return corpo + crc16Pix(corpo);
}

/** Valor do sinal: percentual do orçamento da loja, arredondado. */
export function valorDoSinal(total: Centavos, bps: PontosBase): Centavos {
  return bps > 0 ? percentualDe(total, bps) : 0;
}
