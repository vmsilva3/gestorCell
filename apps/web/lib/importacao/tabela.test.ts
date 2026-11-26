import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { decodificarTexto, lerArquivo, lerTexto, lerXlsx, numeroDaPlanilha, PlanilhaIlegivel } from './tabela.ts';

test('CSV do Excel em português: ponto e vírgula, aspas e linhas vazias no fim', () => {
  const t = lerTexto('Modelo;IMEI;Custo\r\n"iPhone 13; 128";356938035643809;"3.500,00"\r\n"Diz ""oi""";;\r\n;;\r\n');
  assert.deepEqual(t, [['Modelo', 'IMEI', 'Custo'], ['iPhone 13; 128', '356938035643809', '3.500,00'], ['Diz "oi"', '', '']]);
});

test('células coladas do Excel ou Google Planilhas vêm separadas por tabulação', () => {
  assert.deepEqual(lerTexto('Modelo\tIMEI\niPhone 13\t356938035643809'), [['Modelo', 'IMEI'], ['iPhone 13', '356938035643809']]);
});

test('CSV com vírgula', () => {
  assert.deepEqual(lerTexto('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
});

test('texto em Windows-1252 (CSV salvo pelo Excel) é decodificado', () => {
  assert.equal(decodificarTexto(new Uint8Array([0x43, 0x6f, 0x6e, 0x64, 0x69, 0xe7, 0xe3, 0x6f])), 'Condição');
  assert.equal(decodificarTexto(new TextEncoder().encode('﻿Condição')), 'Condição');
});

test('números do Excel no formato brasileiro', () => {
  assert.equal(numeroDaPlanilha('3500'), '3500');
  assert.equal(numeroDaPlanilha('3500.5'), '3500,50');
  assert.equal(numeroDaPlanilha('3499.9999999'), '3500,00');
  assert.equal(numeroDaPlanilha('3.56938035643809E+14'), '356938035643809');
});

// zip mínimo, como o Excel grava (deflate), para testar sem arquivo binário no repositório
function zip(arquivos: Record<string, string>): Uint8Array {
  const locais: Buffer[] = [];
  const centrais: Buffer[] = [];
  let offset = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const dados = deflateRawSync(Buffer.from(conteudo, 'utf8'));
    const n = Buffer.from(nome, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(dados.length, 18); local.writeUInt32LE(Buffer.byteLength(conteudo), 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(dados.length, 20); central.writeUInt32LE(Buffer.byteLength(conteudo), 24);
    central.writeUInt16LE(n.length, 28); central.writeUInt32LE(offset, 42);
    locais.push(local, n, dados);
    centrais.push(central, n);
    offset += 30 + n.length + dados.length;
  }
  const dir = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(Object.keys(arquivos).length, 8);
  fim.writeUInt16LE(Object.keys(arquivos).length, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locais, dir, fim]));
}

const LIVRO = zip({
  'xl/workbook.xml': '<workbook><sheets><sheet name="Estoque" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>Lista Fornecedor &amp; Cia</t></si><si><t>Modelo</t></si><si><t>IMEI</t></si><si><t>Custo</t></si>'
    + '<si><r><t>iPhone 13 </t></r><r><rPr><b/></rPr><t>128GB</t></r></si></sst>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData>'
    + '<row r="1"><c r="A1" t="s"><v>0</v></c></row>'
    + '<row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" t="s"><v>2</v></c><c r="D3" t="s"><v>3</v></c></row>'
    + '<row r="4"><c r="A4" t="s"><v>4</v></c><c r="B4"><v>3.56938035643809E+14</v></c><c r="C4"/><c r="D4"><v>3500.5</v></c></row>'
    + '<row r="5"><c r="A5" t="inlineStr"><is><t>Galaxy S23</t></is></c><c r="B5" t="str"><v>35 693803 564380 9</v></c></row>'
    + '</sheetData></worksheet>',
});

test('xlsx: primeira aba, textos compartilhados e com formatação, posições e números', async () => {
  const t = await lerXlsx(LIVRO);
  assert.deepEqual(t, [
    ['Lista Fornecedor & Cia'],
    [],
    ['Modelo', 'IMEI', '', 'Custo'],
    ['iPhone 13 128GB', '356938035643809', '', '3500,50'],
    ['Galaxy S23', '35 693803 564380 9'],
  ]);
});

test('lerArquivo reconhece pelo conteúdo e recusa o .xls antigo com orientação', async () => {
  assert.equal((await lerArquivo('fornecedor.bin', LIVRO))[2]?.[0], 'Modelo');
  assert.deepEqual(await lerArquivo('a.csv', new TextEncoder().encode('a;b')), [['a', 'b']]);
  await assert.rejects(lerArquivo('a.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0])), (e: unknown) =>
    e instanceof PlanilhaIlegivel && /salve como \.xlsx/.test(e.message));
});
