import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirCrediario, lerParcela, lerValorParcela, lerVencimento, montarCrediario, resumoCrediario, separarCabecalhoCrediario, sugerirColunasCrediario, type LinhaCrediarioPlanilha } from './crediario.ts';

const HOJE = '2026-11-30';
const linha = (o: Partial<LinhaCrediarioPlanilha>): LinhaCrediarioPlanilha => ({ origem: 2, nome: 'Maria Souza', whatsapp: '(11) 98765-4321', documento: '', descricao: '', parcela: '', vencimento: '10/12/2026', valor: '150,00', ...o });

test('vencimento: dia/mês/ano, ano curto, ISO e número do Excel; data que não existe é recusada', () => {
  assert.equal(lerVencimento('10/12/2026'), '2026-12-10');
  assert.equal(lerVencimento('5/1/27'), '2027-01-05');
  assert.equal(lerVencimento('2026-12-10'), '2026-12-10');
  assert.equal(lerVencimento('46366'), '2026-12-10');
  assert.throws(() => lerVencimento('31/02/2026'), /não existe/);
  assert.throws(() => lerVencimento('amanhã'), /não é uma data/);
});

test('valor: reais com vírgula, R$ e o número do Excel com ponto', () => {
  assert.equal(lerValorParcela('R$ 1.234,56'), 123456);
  assert.equal(lerValorParcela('150,5'), 15050);
  assert.equal(lerValorParcela('150.5'), 15050);
  assert.equal(lerValorParcela('99'), 9900);
  assert.throws(() => lerValorParcela(''), /Falta o valor/);
  assert.throws(() => lerValorParcela('0'), /maior que zero/);
});

test('parcela: 2/5, 2 de 5, só 2 ou vazio', () => {
  assert.deepEqual(lerParcela('2/5'), { parcela: 2, parcelas: 5 });
  assert.deepEqual(lerParcela('2 de 5'), { parcela: 2, parcelas: 5 });
  assert.deepEqual(lerParcela('3'), { parcela: 3, parcelas: null });
  assert.deepEqual(lerParcela(''), { parcela: null, parcelas: null });
  assert.throws(() => lerParcela('6/5'), /não entendida/);
});

test('confere: várias parcelas do mesmo cliente passam; a mesma parcela repetida é problema; vencida também entra', () => {
  const r = conferirCrediario([
    linha({ origem: 2, parcela: '1/2', vencimento: '10/11/2026' }),
    linha({ origem: 3, parcela: '2/2' , vencimento: '10/12/2026' }),
    linha({ origem: 4, parcela: '2/2', vencimento: '10/12/2026' }),
    linha({ origem: 5, nome: 'João', whatsapp: '', valor: 'abc' }),
  ], HOJE);
  assert.equal(r.prontos.length, 2);
  assert.equal(r.prontos[0]!.descricao, 'Crediário do sistema anterior');
  assert.deepEqual(r.problemas.map((p) => p.origem), [4, 5]);
  assert.match(r.problemas[0]!.mensagem, /linha 3/);
  assert.deepEqual(resumoCrediario(r.prontos), { clientes: 1, parcelas: 2, total: 30000 });
});

test('cabeçalho comum de planilha é reconhecido sozinho', () => {
  const l = separarCabecalhoCrediario([['Cliente', 'Celular', 'Produto', 'Parcela', 'Vencimento', 'Valor'], ['Maria', '11987654321', 'iPhone 13', '1/3', '10/12/2026', '500,00']]);
  const mapa = sugerirColunasCrediario(l);
  assert.equal(mapa.nome, 0); assert.equal(mapa.whatsapp, 1); assert.equal(mapa.descricao, 2);
  assert.equal(mapa.parcela, 3); assert.equal(mapa.vencimento, 4); assert.equal(mapa.valor, 5);
  const m = montarCrediario(l, mapa, HOJE);
  assert.equal(m.prontos[0]!.descricao, 'iPhone 13');
  assert.equal(m.prontos[0]!.valor, 50000);
});

test('parcela só com o número (sem o total) vai na descrição e a linha passa', () => {
  const r = conferirCrediario([linha({ descricao: 'iPhone 15 Pro (Lacrado)', parcela: '8' }), linha({ origem: 3, descricao: 'iPhone 15 Pro (Lacrado)', parcela: '9', vencimento: '10/01/2027' })], HOJE);
  assert.deepEqual(r.problemas, []);
  assert.equal(r.prontos[0]!.descricao, 'iPhone 15 Pro (Lacrado) · parcela 8');
  assert.equal(r.prontos[0]!.parcela, null);
  assert.equal(r.prontos[0]!.parcelas, null);
  const com = conferirCrediario([linha({ parcela: '2/5' })], HOJE).prontos[0]!;
  assert.deepEqual([com.parcela, com.parcelas, com.descricao], [2, 5, 'Crediário do sistema anterior']);
});
