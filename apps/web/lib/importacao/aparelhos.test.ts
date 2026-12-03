import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPOS_APARELHO, campoDaColuna, casarModelo, dinheiroDaPlanilha, mandarColunaPara, mapaParaSalvar, montarLinhas, normalizar,
  prepararCatalogo, separarCabecalho, sugerirColunas, type MapaColunas,
} from './aparelhos.ts';

const CATALOGO = prepararCatalogo([
  { id: 'iphone-13-128-estelar', nome: 'iPhone 13', capacidadeGb: 128, cor: 'Estelar' },
  { id: 'iphone-13-128-meia-noite', nome: 'iPhone 13', capacidadeGb: 128, cor: 'Meia-noite' },
  { id: 'iphone-13-256-estelar', nome: 'iPhone 13', capacidadeGb: 256, cor: 'Estelar' },
  { id: 'iphone-13-pro-128-grafite', nome: 'iPhone 13 Pro', capacidadeGb: 128, cor: 'Grafite' },
  { id: 'iphone-15-pro-max-1024-titanio-preto', nome: 'iPhone 15 Pro Max', capacidadeGb: 1024, cor: 'Titânio Preto' },
  { id: 'galaxy-s23', nome: 'Galaxy S23', capacidadeGb: null, cor: null },
]);

test('normalizar tira acento, junta espaços e separa a capacidade', () => {
  assert.equal(normalizar('  iPhone 13 128GB  Meia-noite '), 'iphone 13 128 gb meia noite');
  assert.equal(normalizar('Condição'), 'condicao');
});

test('casar modelo: exato, com "Apple", capacidade solta, modelo mais longo e TB', () => {
  assert.equal(casarModelo(normalizar('iPhone 13 128 GB Estelar'), CATALOGO), 'iphone-13-128-estelar');
  assert.equal(casarModelo(normalizar('Apple iPhone 13 128GB Meia-noite'), CATALOGO), 'iphone-13-128-meia-noite');
  assert.equal(casarModelo(normalizar('iphone 13 256 estelar'), CATALOGO), 'iphone-13-256-estelar');
  assert.equal(casarModelo(normalizar('IPHONE 13 PRO 128GB GRAFITE'), CATALOGO), 'iphone-13-pro-128-grafite');
  assert.equal(casarModelo(normalizar('iPhone 15 Pro Max 1TB Titânio Preto'), CATALOGO), 'iphone-15-pro-max-1024-titanio-preto');
  assert.equal(casarModelo(normalizar('Galaxy S23 preto'), CATALOGO), 'galaxy-s23');
});

test('casar modelo: na dúvida não escolhe (falta cor, cor em inglês, modelo desconhecido)', () => {
  assert.equal(casarModelo(normalizar('iPhone 13 128GB'), CATALOGO), null);
  assert.equal(casarModelo(normalizar('iPhone 13 128GB Midnight'), CATALOGO), null);
  assert.equal(casarModelo(normalizar('Moto G84'), CATALOGO), null);
});

test('dinheiro da planilha no formato do formulário', () => {
  assert.equal(dinheiroDaPlanilha('R$ 3.500,00'), '3.500,00');
  assert.equal(dinheiroDaPlanilha('3500.5'), '3500,5');
  assert.equal(dinheiroDaPlanilha('3,500.50'), '3500,50');
  assert.equal(dinheiroDaPlanilha('3500'), '3500');
});

const PLANILHA = [
  ['Lista do fornecedor - novembro'],
  [],
  ['Descrição', 'GB', 'Cor', 'IMEI 1', 'Estado', 'Saúde bateria', 'Valor', 'Preço de venda'],
  ['iPhone 13', '128', 'Estelar', '35 693803 564380 9', 'Seminovo', '87%', '3.100,00', '3.990,00'],
  ['iPhone 13', '128', 'Midnight', '356938035643817', 'lacrado', '', '3200', ''],
  ['iPhone 13', '128', 'Midnight', '356938035643825', 'usado', '0.91', '3200.5', ''],
  ['iPhone 13', '128', 'Estelar', '356938035643809', '', '', '1', ''],
  ['Total', '', '', '', '', '', '9.500,50', ''],
];

test('cabeçalho depois do título e colunas sugeridas pelo nome', () => {
  const l = separarCabecalho(PLANILHA);
  assert.equal(l.linhaCabecalho, 2);
  assert.equal(l.dados.length, 5);
  const m = sugerirColunas(l, null);
  assert.deepEqual(m, { modelo: 0, capacidade: 1, cor: 2, imei: 3, serial: null, condicao: 4, bateria: 5, custo: 6, preco: 7 });
  assert.deepEqual(mapaParaSalvar(l, m), {
    modelo: 'descricao', capacidade: 'gb', cor: 'cor', imei: 'imei 1', condicao: 'estado', bateria: 'saude bateria', custo: 'valor', preco: 'preco de venda',
  });
});

test('mapa salvo vale mais que o palpite; sem cabeçalho, o IMEI é achado pelo conteúdo', () => {
  const l = separarCabecalho(PLANILHA);
  const m = sugerirColunas(l, { colunas: { custo: 'preco de venda', preco: 'valor' }, modelos: {} });
  assert.equal(m.custo, 7);
  assert.equal(m.preco, 6);
  const semCabecalho = separarCabecalho([['iPhone 13 128GB Estelar', '356938035643809', '3100'], ['x', '356938035643817', '1']]);
  assert.equal(semCabecalho.linhaCabecalho, -1);
  assert.deepEqual(semCabecalho.cabecalhos, ['Coluna A', 'Coluna B', 'Coluna C']);
  assert.equal(sugerirColunas(semCabecalho, null).imei, 1);
});

test('linhas da entrada: modelo casado ou escolhido, condição, bateria, dinheiro, repetidas e total ignorado', () => {
  const l = separarCabecalho(PLANILHA);
  const m = sugerirColunas(l, null);
  const r = montarLinhas(l, m, CATALOGO, {});
  assert.equal(r.linhas.length, 3);
  assert.deepEqual(r.repetidas, [7]);
  assert.deepEqual(r.semIdentificacao, [8]);
  assert.deepEqual(r.pendentes, []);
  assert.deepEqual(r.semModelo, [{ chave: 'iphone 13 128 gb midnight', texto: 'iPhone 13 128 GB Midnight', linhas: 2 }]);
  assert.deepEqual(r.linhas[0], {
    origem: 4, textoModelo: 'iPhone 13 128 GB Estelar', chaveModelo: 'iphone 13 128 gb estelar',
    linha: { modeloId: 'iphone-13-128-estelar', imei: '356938035643809', serial: '', condicao: 'seminovo', bateria: '87', custo: '3.100,00', preco: '3.990,00' },
  });
  assert.equal(r.linhas[1]!.linha.condicao, 'lacrado');
  assert.equal(r.linhas[2]!.linha.condicao, 'usado');
  assert.equal(r.linhas[2]!.linha.bateria, '91');
  assert.equal(r.linhas[2]!.linha.custo, '3200,5');

  const escolhido = montarLinhas(l, m, CATALOGO, { 'iphone 13 128 gb midnight': 'iphone-13-128-meia-noite' });
  assert.equal(escolhido.semModelo.length, 0);
  assert.equal(escolhido.linhas[1]!.linha.modeloId, 'iphone-13-128-meia-noite');
});

test('aparelho sem IMEI entra pelo número de série', () => {
  const l = separarCabecalho([['Modelo', 'Serial', 'Custo'], ['Galaxy S23', 'r5cw 1234', '2000']]);
  const r = montarLinhas(l, sugerirColunas(l, null), CATALOGO, {});
  assert.equal(r.linhas[0]!.linha.serial, 'R5CW1234');
  assert.equal(r.linhas[0]!.linha.modeloId, 'galaxy-s23');
});

test('linha sem IMEI com modelo do catálogo entra com IMEI pendente; sem modelo continua de fora', () => {
  const l = separarCabecalho([
    ['Descrição', 'GB', 'Cor', 'IMEI 1', 'Valor'],
    ['iPhone 13', '128', 'Estelar', '', '3.100,00'],
    ['Aparelho velho', '', '', '', '200'],
    ['iPhone 13', '128', 'Estelar', '', '3.000,00'],
  ]);
  const r = montarLinhas(l, sugerirColunas(l, null), CATALOGO, {});
  assert.deepEqual(r.pendentes, [2, 4]);
  assert.deepEqual(r.semIdentificacao, [3]);
  assert.equal(r.linhas.length, 2);
  assert.equal(r.linhas[0]!.linha.imei, '');
  assert.equal(r.linhas[0]!.linha.modeloId, 'iphone-13-128-estelar');
});

test('colunas: cada coluna vai para um campo, e o campo sai da coluna onde estava', () => {
  const vazio = Object.fromEntries(CAMPOS_APARELHO.map((c) => [c, null])) as MapaColunas;
  let m = mandarColunaPara(vazio, 2, 'imei');
  assert.equal(campoDaColuna(m, 2), 'imei');
  m = mandarColunaPara(m, 4, 'imei');
  assert.equal(m.imei, 4);
  assert.equal(campoDaColuna(m, 2), null);
  m = mandarColunaPara(m, 4, 'custo');
  assert.equal(m.imei, null);
  assert.equal(m.custo, 4);
  m = mandarColunaPara(m, 4, null);
  assert.equal(campoDaColuna(m, 4), null);
});
