import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemAtivo, itensDoMenu, type ItemMenu } from './menu.ts';

test('menu respeita a permissão de ver', () => {
  assert.deepEqual(itensDoMenu(['inicio.ver']).map((i) => i.href), ['/']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'estoque.ver']).map((i) => i.href), ['/', '/estoque']);
  assert.deepEqual(itensDoMenu(['estoque.ver']).map((i) => i.href), ['/estoque']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'config.loja']).map((i) => i.href), ['/', '/configuracoes']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'estoque.ver', 'venda.criar']).map((i) => i.href), ['/', '/vender', '/estoque', '/caixa']);
  assert.deepEqual(itensDoMenu(['inicio.ver', 'os.ver']).map((i) => i.href), ['/', '/assistencia']);
  // no celular a barra tem no máximo 5; Configurações vai para o topo
  const todos = itensDoMenu(['inicio.ver', 'venda.criar', 'os.ver', 'estoque.ver', 'config.loja']);
  assert.equal(todos.filter((i) => i.celular).length, 5);
  assert.equal(todos.find((i) => i.href === '/configuracoes')!.celular, false);
  assert.equal(itensDoMenu(['inicio.ver', 'financeiro.ver']).find((i) => i.href === '/financeiro')!.celular, false);
  assert.deepEqual(itensDoMenu([]), []);
});

test('item ativo é o mais específico', () => {
  const itens: ItemMenu[] = [
    { rotulo: 'Início', href: '/', permissao: 'inicio.ver', celular: true },
    { rotulo: 'Estoque', href: '/estoque', permissao: 'estoque.ver', celular: true },
    { rotulo: 'Entrada', href: '/estoque/entrada', permissao: 'estoque.entrada', celular: false },
  ];
  assert.equal(itemAtivo(itens, '/'), '/');
  assert.equal(itemAtivo(itens, '/estoque'), '/estoque');
  assert.equal(itemAtivo(itens, '/estoque/abc'), '/estoque');
  assert.equal(itemAtivo(itens, '/estoque/entrada'), '/estoque/entrada');
  assert.equal(itemAtivo(itens, '/estoquex'), null);
  assert.equal(itemAtivo(itens, '/outra'), null);
});
