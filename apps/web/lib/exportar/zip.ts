// Arquivo .zip sem biblioteca: cada arquivo comprimido com o deflate do
// próprio Node (formato ZIP padrão, abre no Windows, no Mac e no celular).
// `lerZip` existe para os testes conferirem o que foi gerado.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

export interface ArquivoZip { nome: string; conteudo: string | Uint8Array }

/** Data e hora no formato do DOS, que o ZIP usa (hora local de quem gerou). */
function dataDos(d: Date): { hora: number; dia: number } {
  const ano = Math.max(1980, d.getFullYear());
  return {
    hora: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    dia: ((ano - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/** Junta os arquivos num .zip. Nomes em UTF-8 (bit 11), sem pastas. */
export function gerarZip(arquivos: readonly ArquivoZip[], quando: Date = new Date()): Uint8Array {
  const { hora, dia } = dataDos(quando);
  const locais: Buffer[] = [];
  const centrais: Buffer[] = [];
  let posicao = 0;
  for (const a of arquivos) {
    const nome = Buffer.from(a.nome, 'utf8');
    const dados = typeof a.conteudo === 'string' ? Buffer.from(a.conteudo, 'utf8') : Buffer.from(a.conteudo);
    const comprimido = deflateRawSync(dados, { level: 9 });
    const crc = crc32(dados);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // versão para extrair
    local.writeUInt16LE(0x0800, 6); // nome em UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(hora, 10);
    local.writeUInt16LE(dia, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nome.length, 26);
    local.writeUInt16LE(0, 28);
    locais.push(local, nome, comprimido);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // feito por
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(hora, 12);
    central.writeUInt16LE(dia, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(dados.length, 24);
    central.writeUInt16LE(nome.length, 28);
    central.writeUInt32LE(posicao, 42);
    centrais.push(central, nome);

    posicao += local.length + nome.length + comprimido.length;
  }
  const diretorio = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(arquivos.length, 8);
  fim.writeUInt16LE(arquivos.length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(posicao, 16);
  return new Uint8Array(Buffer.concat([...locais, diretorio, fim]));
}

/** Lê um .zip gerado por `gerarZip` (testes): nome → texto. Confere o CRC de cada arquivo. */
export function lerZip(zip: Uint8Array): Map<string, string> {
  const b = Buffer.from(zip);
  const fim = b.length - 22;
  if (b.readUInt32LE(fim) !== 0x06054b50) throw new Error('ZIP sem o fim do diretório.');
  const total = b.readUInt16LE(fim + 10);
  let p = b.readUInt32LE(fim + 16);
  const saida = new Map<string, string>();
  for (let i = 0; i < total; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP com diretório inválido.');
    const crc = b.readUInt32LE(p + 16);
    const tamanho = b.readUInt32LE(p + 20);
    const nomeLen = b.readUInt16LE(p + 28);
    const extraLen = b.readUInt16LE(p + 30);
    const comentLen = b.readUInt16LE(p + 32);
    const local = b.readUInt32LE(p + 42);
    const nome = b.subarray(p + 46, p + 46 + nomeLen).toString('utf8');
    const inicio = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const dados = inflateRawSync(b.subarray(inicio, inicio + tamanho));
    if (crc32(dados) !== crc) throw new Error(`CRC errado em ${nome}.`);
    saida.set(nome, dados.toString('utf8'));
    p += 46 + nomeLen + extraLen + comentLen;
  }
  return saida;
}
