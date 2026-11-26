import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enderecoEstoque, escaparLike, lerBusca, lerFiltros } from './filtros.ts';

test('filtros padrão: em estoque, sem busca, página 1', () => {
  assert.deepEqual(lerFiltros({}), { situacao: 'estoque', busca: { tipo: 'nenhuma' }, pagina: 1 });
});

test('situação e página inválidas voltam ao padrão', () => {
  const f = lerFiltros({ situacao: 'hackeado', pagina: '-3' });
  assert.equal(f.situacao, 'estoque');
  assert.equal(f.pagina, 1);
  assert.equal(lerFiltros({ situacao: 'toString' }).situacao, 'estoque');
  assert.equal(lerFiltros({ pagina: '99999999' }).pagina, 1);
  assert.equal(lerFiltros({ situacao: ['vendido', 'x'], pagina: '3' }).situacao, 'vendido');
  assert.equal(lerFiltros({ pagina: '3' }).pagina, 3);
});

test('busca só com dígitos procura IMEI, mesmo com espaços como na etiqueta', () => {
  assert.deepEqual(lerBusca('35 412309 551820 7'), { tipo: 'numero', valor: '354123095518207' });
  assert.deepEqual(lerBusca('8207'), { tipo: 'numero', valor: '8207' });
  assert.equal(lerBusca('123').tipo, 'texto');
});

test('busca de texto escapa curingas do LIKE', () => {
  const b = lerBusca('  iPhone   13 ');
  assert.equal(b.tipo, 'texto');
  if (b.tipo === 'texto') {
    assert.equal(b.valor, 'iPhone 13');
    assert.equal(b.padraoLike, '%iPhone 13%');
    assert.equal(b.serial, '%IPHONE13%');
  }
  assert.equal(escaparLike('100%_a\\b'), '100\\%\\_a\\\\b');
  assert.deepEqual(lerBusca('   '), { tipo: 'nenhuma' });
});

test('endereço da lista guarda só o que não é padrão', () => {
  assert.equal(enderecoEstoque({ situacao: 'estoque' }), '/estoque');
  assert.equal(enderecoEstoque({ situacao: 'vendido', busca: ' 13 ', pagina: 2 }), '/estoque?situacao=vendido&busca=13&pagina=2');
});
