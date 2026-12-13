import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirCelular, itemAtivo, itensDoComputador, itensDoMenu, type ItemMenu } from './menu.ts';

test('menu respeita a permissão de ver', () => {
  assert.deepEqual(itensDoMenu(['inicio.ver']).map((i) => i.href), ['/']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'estoque.ver']).map((i) => i.href), ['/', '/estoque']);
  assert.deepEqual(itensDoMenu(['estoque.ver']).map((i) => i.href), ['/estoque']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'config.loja']).map((i) => i.href), ['/', '/configuracoes']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'estoque.ver', 'venda.criar']).map((i) => i.href), ['/', '/vender', '/estoque', '/caixa']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'os.ver']).map((i) => i.href), ['/', '/assistencia']);
  assert.equal(itensDoMenu(['inicio.ver', 'financeiro.ver']).find((i) => i.href === '/financeiro')!.celular, false);
  assert.deepEqual(itensDoMenu([]), []);
});

test('celular: até 5 telas ficam todas na barra; com mais, 4 do dia a dia e o resto em Mais', () => {
  const poucas = dividirCelular(itensDoMenu(['inicio.ver', 'venda.criar', 'os.ver', 'estoque.ver']));
  assert.deepEqual(poucas.barra.map((i) => i.href), ['/', '/vender', '/estoque', '/assistencia', '/caixa']);
  assert.deepEqual(poucas.mais, []);
  const dono = dividirCelular(itensDoMenu(['inicio.ver', 'venda.criar', 'os.ver', 'estoque.ver', 'clientes.ver', 'financeiro.ver', 'relatorios.ver', 'config.loja']));
  assert.deepEqual(dono.barra.map((i) => i.href), ['/', '/vender', '/estoque', '/assistencia']);
  assert.deepEqual(dono.mais.map((i) => i.href), ['/caixa', '/clientes', '/financeiro', '/relatorios', '/configuracoes']);
  // técnico sem vender: o que sobra sobe para a barra
  const tecnico = dividirCelular(itensDoMenu(['inicio.ver', 'os.ver', 'estoque.ver', 'clientes.ver', 'relatorios.ver', 'config.loja']));
  assert.deepEqual(tecnico.barra.map((i) => i.href), ['/', '/estoque', '/assistencia', '/clientes']);
  assert.deepEqual(tecnico.mais.map((i) => i.href), ['/relatorios', '/configuracoes']);
});

test('item ativo é o mais específico', () => {
  const itens: ItemMenu[] = [
    { rotulo: 'Início', href: '/', permissao: 'inicio.ver', icone: 'inicio', celular: true },
    { rotulo: 'Estoque', href: '/estoque', permissao: 'estoque.ver', icone: 'estoque', celular: true },
    { rotulo: 'Entrada', href: '/estoque/entrada', permissao: 'estoque.entrada', icone: 'estoque', celular: false },
  ];
  assert.equal(itemAtivo(itens, '/'), '/');
  assert.equal(itemAtivo(itens, '/estoque'), '/estoque');
  assert.equal(itemAtivo(itens, '/estoque/abc'), '/estoque');
  assert.equal(itemAtivo(itens, '/estoque/entrada'), '/estoque/entrada');
  assert.equal(itemAtivo(itens, '/estoquex'), null);
  assert.equal(itemAtivo(itens, '/outra'), null);
});

test('computador: ordem do protótipo, sem Caixa (aviso) nem Configurações (marca), e só o que pode ver', () => {
  const dono = ['inicio.ver', 'venda.criar', 'os.ver', 'estoque.ver', 'clientes.ver', 'financeiro.ver', 'relatorios.ver', 'config.loja'];
  assert.deepEqual(itensDoComputador(dono).map((i) => i.rotulo), ['Início', 'Vender', 'Estoque', 'Assistência', 'Financeiro', 'Clientes', 'Relatórios']);
  assert.deepEqual(itensDoComputador(['inicio.ver', 'os.ver', 'estoque.ver']).map((i) => i.href), ['/', '/estoque', '/assistencia']);
});
