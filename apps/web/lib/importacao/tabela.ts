// Planilha → tabela de textos (string[][]), sem dependências: CSV (vírgula,
// ponto e vírgula ou tabulação), células coladas do Excel/Google Planilhas e
// arquivo .xlsx (zip com XML, aberto com o DecompressionStream do navegador).
// Roda no navegador e no Node 22 (testes).

export const LIMITE_LINHAS = 2000;
export const LIMITE_COLUNAS = 40;

export type Tabela = string[][];

/** Bytes de um arquivo de texto: UTF-8 (com ou sem BOM) ou, se não for, Windows-1252 (CSV salvo pelo Excel). */
export function decodificarTexto(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function separadorProvavel(texto: string): string {
  const primeira = texto.split(/\r?\n/).find((l) => l.trim()) ?? '';
  if (primeira.includes('\t')) return '\t';
  const conta = (c: string) => primeira.split(c).length - 1;
  return conta(';') >= conta(',') && conta(';') > 0 ? ';' : ',';
}

/** CSV ou células coladas. Aspas duplas como no Excel ("a;b" e "" para aspas). */
export function lerTexto(texto: string): Tabela {
  const sep = separadorProvavel(texto);
  const linhas: Tabela = [];
  let linha: string[] = [];
  let celula = '';
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { celula += '"'; i++; } else aspas = false;
      } else celula += c;
      continue;
    }
    if (c === '"' && celula === '') aspas = true;
    else if (c === sep) { linha.push(celula); celula = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(celula); celula = '';
      linhas.push(linha); linha = [];
      if (linhas.length >= LIMITE_LINHAS) break;
    } else celula += c;
  }
  if (celula !== '' || linha.length > 0) { linha.push(celula); linhas.push(linha); }
  return limpar(linhas);
}

/** Tira espaços das pontas, corta colunas demais e remove linhas vazias do fim. */
function limpar(t: Tabela): Tabela {
  const r = t.slice(0, LIMITE_LINHAS).map((l) => l.slice(0, LIMITE_COLUNAS).map((c) => c.replace(/ /g, ' ').trim()));
  while (r.length > 0 && r[r.length - 1]!.every((c) => c === '')) r.pop();
  return r;
}

// ---------------------------------------------------------------- .xlsx

export class PlanilhaIlegivel extends Error {}

const u16 = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number) => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0;

async function inflar(dados: Uint8Array): Promise<Uint8Array> {
  const fluxo = new Blob([dados as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

/** Lê os arquivos de um zip (só os nomes pedidos). */
async function abrirZip(b: Uint8Array, querer: (nome: string) => boolean): Promise<Map<string, string>> {
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (u32(b, i) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new PlanilhaIlegivel('não é um arquivo .xlsx');
  const total = u16(b, fim + 10);
  let p = u32(b, fim + 16);
  const arquivos = new Map<string, string>();
  const utf8 = new TextDecoder('utf-8');
  for (let n = 0; n < total; n++) {
    if (u32(b, p) !== 0x02014b50) throw new PlanilhaIlegivel('zip corrompido');
    const metodo = u16(b, p + 10);
    const tamanho = u32(b, p + 20);
    const nomeLen = u16(b, p + 28);
    const extra = u16(b, p + 30);
    const coment = u16(b, p + 32);
    const local = u32(b, p + 42);
    const nome = utf8.decode(b.subarray(p + 46, p + 46 + nomeLen));
    p += 46 + nomeLen + extra + coment;
    if (!querer(nome)) continue;
    if (u32(b, local) !== 0x04034b50) throw new PlanilhaIlegivel('zip corrompido');
    const inicio = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const bruto = b.subarray(inicio, inicio + tamanho);
    const dados = metodo === 0 ? bruto : metodo === 8 ? await inflar(bruto) : null;
    if (!dados) throw new PlanilhaIlegivel('compressão não suportada');
    arquivos.set(nome, utf8.decode(dados));
  }
  return arquivos;
}

function desescapar(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

/** Texto de um <si> ou <is>: junta os <t> (texto com formatação vem em pedaços). */
function textoRico(xml: string): string {
  const semFonetica = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let r = '';
  for (const m of semFonetica.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) r += m[1];
  return desescapar(r);
}

/** Número como o Excel guarda ("3500.5", "3.56938035643809E+14") no formato brasileiro ("3500,50", "356938035643809"). */
export function numeroDaPlanilha(v: string): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  if (Number.isInteger(n)) return Math.abs(n) < 1e21 ? n.toFixed(0) : v;
  return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
}

function colunaDe(ref: string): number {
  let c = 0;
  for (const ch of ref.replace(/\d+$/, '')) c = c * 26 + (ch.charCodeAt(0) - 64);
  return c - 1;
}

/** Primeira aba de um .xlsx como tabela de textos. */
export async function lerXlsx(bytes: Uint8Array): Promise<Tabela> {
  if (u32(bytes, 0) !== 0x04034b50) throw new PlanilhaIlegivel('não é um arquivo .xlsx');
  const arquivos = await abrirZip(bytes, (n) =>
    n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || n.startsWith('xl/worksheets/sheet'));
  const livro = arquivos.get('xl/workbook.xml') ?? '';
  const rels = arquivos.get('xl/_rels/workbook.xml.rels') ?? '';
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(livro)?.[1];
  let caminho = 'xl/worksheets/sheet1.xml';
  if (rid) {
    for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
      if (m[0].includes(`Id="${rid}"`)) {
        const alvo = /Target="([^"]+)"/.exec(m[0])?.[1];
        if (alvo) caminho = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`;
      }
    }
  }
  const folha = arquivos.get(caminho);
  if (!folha) throw new PlanilhaIlegivel('planilha sem abas');
  const compartilhados = [...(arquivos.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoRico(m[1]!));

  const linhas: Tabela = [];
  for (const mr of folha.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const numero = Number(/\br="(\d+)"/.exec(mr[1]!)?.[1] ?? linhas.length + 1) - 1;
    if (numero >= LIMITE_LINHAS) break;
    const linha: string[] = [];
    for (const mc of (mr[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = mc[1]!;
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const col = ref ? colunaDe(ref) : linha.length;
      if (col >= LIMITE_COLUNAS) continue;
      const tipo = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? 'n';
      const corpo = mc[2] ?? '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1];
      let texto = '';
      if (tipo === 's') texto = compartilhados[Number(v)] ?? '';
      else if (tipo === 'inlineStr') texto = textoRico(corpo);
      else if (tipo === 'str' || tipo === 'e') texto = desescapar(v ?? '');
      else if (tipo === 'b') texto = v === '1' ? 'VERDADEIRO' : 'FALSO';
      else texto = v === undefined ? '' : numeroDaPlanilha(v);
      while (linha.length < col) linha.push('');
      linha[col] = texto;
    }
    while (linhas.length < numero) linhas.push([]);
    linhas[numero] = linha;
  }
  return limpar(linhas);
}

/** Arquivo escolhido pela pessoa → tabela. Avisa quando é .xls antigo. */
export async function lerArquivo(nome: string, bytes: Uint8Array): Promise<Tabela> {
  if (bytes.length >= 4 && u32(bytes, 0) === 0x04034b50) return lerXlsx(bytes);
  if (bytes.length >= 4 && u32(bytes, 0) === 0xe011cfd0) {
    throw new PlanilhaIlegivel('Este é o formato antigo do Excel (.xls). Abra no Excel e salve como .xlsx ou .csv.');
  }
  if (/\.(xlsx|xlsm)$/i.test(nome)) throw new PlanilhaIlegivel('Não consegui abrir este .xlsx. Salve de novo pelo Excel ou exporte como .csv.');
  return lerTexto(decodificarTexto(bytes));
}
