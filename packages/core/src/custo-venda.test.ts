import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comissaoDaVenda } from './comissao.ts';
import { lerCustosVenda, lerCustoVenda, somarCustosVenda } from './custo-venda.ts';
import { ErroDominio } from './erros.ts';
import { calcularVenda } from './venda.ts';

const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
const conta = '11111111-2222-3333-4444-555555555555';
const capinha = { tipo: 'brinde', descricao: 'Capinha 18 Pro Max', valor: 2000, conta: 'ligar', lancamentoId: conta };

test('brinde e frete baixam o lucro sem mudar o total cobrado', () => {
  const itens = [
    { chave: 'a', quantidade: 1, precoUnitario: 926000, custoUnitario: 850000 },
    { chave: 'b', quantidade: 1, precoUnitario: 244000, custoUnitario: 213000 },
  ];
  const sem = calcularVenda({ itens, desconto: null, pagamentos: [] });
  assert.deepEqual([sem.total, sem.lucro, sem.margemBps, sem.custosDaVenda], [1170000, 107000, 915, 0]);
  const custos = lerCustosVenda([capinha, { ...capinha, descricao: 'Carregador', valor: 9000 }]);
  const com = calcularVenda({ itens, desconto: null, pagamentos: [], custosDaVenda: somarCustosVenda(custos) });
  assert.deepEqual([com.total, com.lucro, com.margemBps, com.custosDaVenda], [1170000, 96000, 821, 11000]);
  // comissão sobre o lucro desconta os custos; sobre o total, não
  const base = { total: com.total, taxas: com.taxas, bps: 1000 };
  assert.equal(comissaoDaVenda({ ...base, custo: com.custo, base: 'lucro' }), 9600);
  assert.equal(comissaoDaVenda({ ...base, custo: com.custo, base: 'total' }), 117000);
});

test('custo pode deixar a venda no prejuízo, mas nunca é negativo', () => {
  const itens = [{ chave: 'a', quantidade: 1, precoUnitario: 1000, custoUnitario: 500 }];
  assert.equal(calcularVenda({ itens, desconto: null, pagamentos: [], custosDaVenda: 900 }).lucro, -400);
  assert.throws(() => calcularVenda({ itens, desconto: null, pagamentos: [], custosDaVenda: -1 }), erro('CUSTO_VALOR'));
});

test('leitura do custo confere tipo, descrição, valor e conta', () => {
  assert.deepEqual(lerCustoVenda({ ...capinha, descricao: '  Capinha   18 ' }), { ...capinha, descricao: 'Capinha 18' });
  assert.throws(() => lerCustoVenda({ ...capinha, tipo: 'x' }), erro('CUSTO_TIPO'));
  assert.throws(() => lerCustoVenda({ ...capinha, descricao: ' ' }), erro('CUSTO_DESCRICAO'));
  for (const valor of [0, -1, 1.5, '20', 100_000_001]) assert.throws(() => lerCustoVenda({ ...capinha, valor }), erro('CUSTO_VALOR'));
  assert.throws(() => lerCustoVenda({ ...capinha, lancamentoId: 'nada' }), erro('CUSTO_SEM_CONTA'));
  // sem ligar, a conta mandada pela tela é ignorada
  assert.equal(lerCustoVenda({ ...capinha, conta: 'criar' }).lancamentoId, null);
  assert.equal(lerCustoVenda({ ...capinha, conta: undefined }).conta, 'nenhuma');
  assert.deepEqual(lerCustosVenda(undefined), []);
  assert.throws(() => lerCustosVenda(Array(21).fill(capinha)), erro('CUSTOS_DEMAIS'));
});
