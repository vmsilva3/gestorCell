import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirClientes, dataDaPlanilha, montarClientes, separarCabecalhoClientes, sugerirColunasClientes } from './clientes.ts';

const hoje = '2026-11-30';

test('planilha de clientes: colunas pelo cabeçalho, WhatsApp opcional, aniversário do Excel', () => {
  const l = separarCabecalhoClientes([
    ['Nome do cliente', 'Celular', 'CPF', 'Data de nascimento', 'Obs'],
    ['Ana Lima', '(11) 98888-7777', '', '32950', 'gosta de capinha'],
    ['Bruno Reis', '', '', '15/03', ''],
    ['', '11977776666', '', '', ''],
  ]);
  const mapa = sugerirColunasClientes(l);
  assert.equal(mapa.nome, 0);
  assert.equal(mapa.whatsapp, 1);
  assert.equal(mapa.aniversario, 3);
  const r = montarClientes(l, mapa, hoje);
  assert.equal(r.linhas.length, 2);
  assert.equal(r.problemas.length, 0);
  assert.equal(r.prontos[0]!.dados.aniversario, '1990-03-18');
  assert.equal(r.prontos[1]!.dados.whatsapp, null);
  assert.equal(r.prontos[1]!.dados.aniversario, '1904-03-15');
});

test('WhatsApp repetido e CPF inválido viram problema da linha', () => {
  const linha = (origem: number, nome: string, whatsapp: string, documento = '') =>
    ({ origem, nome, whatsapp, documento, email: '', aniversario: '', endereco: '', canal: '', observacao: '' });
  const r = conferirClientes([linha(2, 'Ana', '11988887777'), linha(3, 'Outra Ana', '(11) 98888-7777'), linha(4, 'Caio', '', '111.111.111-11')], hoje);
  assert.equal(r.prontos.length, 1);
  assert.deepEqual(r.problemas.map((p) => p.origem), [3, 4]);
});

test('data do Excel', () => {
  assert.equal(dataDaPlanilha('45000'), '2023-03-15');
  assert.equal(dataDaPlanilha('2024-05-01T00:00:00'), '2024-05-01');
  assert.equal(dataDaPlanilha('15/03/1990'), '15/03/1990');
});
