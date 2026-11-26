import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirProdutos, montarProdutos, separarCabecalhoProdutos, sugerirColunasProdutos, validarLinhaProduto } from './produtos.ts';

const PLANILHA = [
  ['Estoque da loja'],
  ['Cód.', 'Descrição', 'Tipo', 'Qtd', 'Estoque mínimo', 'Custo', 'Valor'],
  ['7891234567895', 'Capinha iPhone 13', 'Acessório', '10', '3', '10,00', '49,90'],
  ['', 'Película 3D', '', '25', '', '2.5', '19.9'],
  ['TELA-IP11', 'Tela iPhone 11', 'Peça', '2', '1', 'R$ 180,00', ''],
  ['', 'Cabo USB-C', '', '', '', '', '29,90'],
  ['', '', '', '37', '', '', ''],
];

test('colunas de acessórios pelo cabeçalho, com título antes', () => {
  const l = separarCabecalhoProdutos(PLANILHA);
  assert.equal(l.linhaCabecalho, 1);
  assert.deepEqual(sugerirColunasProdutos(l, null), {
    codigoBarras: 0, nome: 1, categoria: 2, quantidade: 3, estoqueMinimo: 4, custo: 5, preco: 6,
  });
  assert.equal(sugerirColunasProdutos(l, { preco: 'custo', custo: 'valor' }).preco, 5);
});

test('linhas prontas: categoria, dinheiro no formato do Excel, sem quantidade não faz entrada, total ignorado', () => {
  const l = separarCabecalhoProdutos(PLANILHA);
  const r = montarProdutos(l, sugerirColunasProdutos(l, null));
  assert.equal(r.linhas.length, 4);
  assert.deepEqual(r.problemas, []);
  assert.deepEqual(r.prontos.map((p) => [p.origem, p.dados.nome, p.dados.categoria, p.dados.codigoBarras, p.dados.preco, p.dados.estoqueMinimo, p.entrada]), [
    [3, 'Capinha iPhone 13', 'acessorio', '7891234567895', 4990, 3, { quantidade: 10, custo: 1000 }],
    [4, 'Película 3D', 'acessorio', null, 1990, 0, { quantidade: 25, custo: 250 }],
    [5, 'Tela iPhone 11', 'peca', 'TELA-IP11', null, 1, { quantidade: 2, custo: 18000 }],
    [6, 'Cabo USB-C', 'acessorio', null, 2990, 0, null],
  ]);
});

test('problemas apontam a linha: sem nome, quantidade sem custo, quantidade inválida, repetidos', () => {
  const base = { codigoBarras: '', categoria: '', quantidade: '', custo: '', preco: '', estoqueMinimo: '' };
  const r = conferirProdutos([
    { ...base, origem: 2, nome: '', codigoBarras: '7891234567895', quantidade: '1', custo: '1' },
    { ...base, origem: 3, nome: 'Capinha', quantidade: '5' },
    { ...base, origem: 4, nome: 'Fone', quantidade: '2,5', custo: '10' },
    { ...base, origem: 5, nome: 'Cabo', codigoBarras: 'abc-123' },
    { ...base, origem: 6, nome: 'Cabo outro', codigoBarras: 'ABC-123' },
    { ...base, origem: 7, nome: 'Fonte 20W' },
    { ...base, origem: 8, nome: 'fonte  20w' },
  ]);
  assert.deepEqual(r.problemas, [
    { origem: 2, mensagem: 'Informe o nome do produto.' },
    { origem: 3, mensagem: 'Com quantidade, informe o custo de cada unidade.' },
    { origem: 4, mensagem: 'Informe uma quantidade inteira de 1 a 99.999.' },
    { origem: 6, mensagem: 'Código repetido na planilha (linha 5).' },
    { origem: 8, mensagem: 'Produto repetido na planilha (linha 7).' },
  ]);
  assert.deepEqual(r.prontos.map((p) => p.origem), [5, 7]);
});

test('quantidade "10.00" do Excel vale 10; zero não faz entrada', () => {
  const base = { origem: 2, nome: 'Capinha', codigoBarras: '', categoria: '', preco: '', estoqueMinimo: '' };
  const dez = validarLinhaProduto({ ...base, quantidade: '10.00', custo: '5' });
  assert.ok('pronto' in dez && dez.pronto.entrada?.quantidade === 10);
  const zero = validarLinhaProduto({ ...base, quantidade: '0', custo: '' });
  assert.ok('pronto' in zero && zero.pronto.entrada === null);
});
