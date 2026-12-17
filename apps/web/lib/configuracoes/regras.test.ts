import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERMISSOES } from '@gestorcell/core';
import { abasVisiveis, escolherAba, lerNumeracao, PERMISSOES_SENSIVEIS, validarDadosLoja } from './regras.ts';

test('dados da loja: nome limpo, CNPJ opcional e validado nos dois formatos', () => {
  assert.deepEqual(validarDadosLoja({ nome: '  Mais   iPhones ', cnpj: '' }), { dados: { nome: 'Mais iPhones', cnpj: null }, erros: {} });
  assert.equal(validarDadosLoja({ nome: 'X', cnpj: '11.222.333/0001-81' }).dados.cnpj, '11222333000181');
  assert.equal(validarDadosLoja({ nome: 'X', cnpj: '12.abc.345/01de-35' }).dados.cnpj, '12ABC34501DE35');
  assert.ok(validarDadosLoja({ nome: 'X', cnpj: '11.222.333/0001-80' }).erros.cnpj);
  assert.ok(validarDadosLoja({ nome: '', cnpj: '' }).erros.nome);
  assert.ok(validarDadosLoja({ nome: 'a'.repeat(121), cnpj: '' }).erros.nome);
});

test('numeração: chave conhecida e número inteiro positivo', () => {
  assert.deepEqual(lerNumeracao('venda', '1.271'), { chave: 'venda', inicio: 1271 });
  assert.deepEqual(lerNumeracao('entrada', ' 58 '), { chave: 'entrada', inicio: 58 });
  for (const [c, t] of [['venda', '0'], ['venda', '-1'], ['venda', '1,5'], ['venda', ''], ['venda', '1234567890'], ['boleto', '10']] as const) {
    assert.ok('erro' in lerNumeracao(c, t), `${c} ${t}`);
  }
});

test('abas: pedida na URL se puder ver; sem perfis, começa nas maquininhas', () => {
  assert.equal(escolherAba(undefined, true), 'permissoes');
  assert.equal(escolherAba('loja', true), 'loja');
  assert.equal(escolherAba('xyz', true), 'permissoes');
  assert.equal(escolherAba('permissoes', false), 'maquininhas');
  assert.equal(escolherAba(undefined, false), 'maquininhas');
  assert.deepEqual(abasVisiveis(false).map((a) => a.chave), ['maquininhas', 'garantia', 'checklist', 'margens', 'listas', 'loja']);
  assert.equal(escolherAba('margens', false), 'margens');
  // Assinatura só com config.assinatura (o Dono, por padrão)
  assert.equal(escolherAba('assinatura', true), 'permissoes');
  assert.equal(escolherAba('assinatura', true, true), 'assinatura');
  assert.equal(abasVisiveis(true, true).at(-1)?.chave, 'assinatura');
});

test('permissões sensíveis existem na lista de permissões', () => {
  for (const p of PERMISSOES_SENSIVEIS) assert.ok(p in PERMISSOES, p);
});
