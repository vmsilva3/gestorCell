import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisoDeFora, enderecoEstoque, escaparLike, etiquetasDosFiltros, lerBusca, lerFiltros, ordensDaSituacao, parametrosDe, SEM_FILTROS } from './filtros.ts';

test('filtros padrão: em estoque, sem busca, página 1', () => {
  assert.deepEqual(lerFiltros({}), {
    situacao: 'estoque', busca: { tipo: 'nenhuma' }, textoBusca: '', condicoes: [], precoDe: null, precoAte: null,
    bateriaMin: null, ordem: 'novo', erro: null, pagina: 1,
  });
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
  assert.equal(enderecoEstoque({ situacao: 'vendido', textoBusca: ' 13 ', pagina: 2 }), '/estoque?situacao=vendido&busca=13&pagina=2');
});

const doEndereco = (e: string) => lerFiltros(parametrosDe(new URLSearchParams(e.split('?')[1] ?? '')));

test('condição, preço, bateria e ordem vão e voltam pelo endereço', () => {
  const e = '/estoque?situacao=disponivel&busca=iphone&condicao=seminovo&condicao=usado&preco_de=1000&preco_ate=2500%2C50&bateria=85&ordem=menor_preco';
  const f = doEndereco(e);
  assert.deepEqual(f.condicoes, ['seminovo', 'usado']);
  assert.equal(f.precoDe, 100000);
  assert.equal(f.precoAte, 250050);
  assert.equal(f.bateriaMin, 85);
  assert.equal(f.ordem, 'menor_preco');
  assert.equal(enderecoEstoque(f), e);
  // tirar os filtros mantém situação, busca e ordem
  assert.equal(enderecoEstoque({ ...f, ...SEM_FILTROS }), '/estoque?situacao=disponivel&busca=iphone&ordem=menor_preco');
});

test('filtro que não serve não vira consulta', () => {
  assert.deepEqual(lerFiltros({ condicao: ['toString', 'novo', 'usado', 'usado'] }).condicoes, ['usado']);
  assert.equal(lerFiltros({ ordem: 'custo' }).ordem, 'novo');
  const faixa = lerFiltros({ preco_de: '3.000,00', preco_ate: '2.000', bateria: '80' });
  assert.deepEqual([faixa.precoDe, faixa.precoAte, faixa.bateriaMin], [null, null, 80]);
  assert.match(faixa.erro!, /"De" está maior/);
  assert.match(lerFiltros({ preco_ate: 'abc' }).erro!, /Não entendi o valor/);
  assert.match(lerFiltros({ preco_de: '-5' }).erro!, /negativo/);
  for (const b of ['0', '101', '8,5', 'x']) assert.match(lerFiltros({ bateria: b }).erro!, /1 a 100%/, b);
  assert.equal(lerFiltros({ bateria: '85 %' }).bateriaMin, 85);
  assert.equal(lerFiltros({ busca: 'a\u0000b' }).textoBusca, 'a b');
});

test('"Mais parado" não vale para quem já saiu do estoque', () => {
  assert.ok(ordensDaSituacao('estoque').includes('parado'));
  assert.equal(lerFiltros({ situacao: 'vendido', ordem: 'parado' }).ordem, 'novo');
  assert.equal(enderecoEstoque({ situacao: 'baixado', ordem: 'parado' }), '/estoque?situacao=baixado');
});

test('uma etiqueta por filtro ligado; cada uma tira só o seu e volta à página 1', () => {
  assert.deepEqual(etiquetasDosFiltros(lerFiltros({ situacao: 'vendido', busca: 'x' })), []);
  const f = lerFiltros({ condicao: ['seminovo', 'usado'], preco_ate: '2500', bateria: '85', pagina: '3' });
  assert.deepEqual(etiquetasDosFiltros(f), [
    { rotulo: 'Seminovo', semEla: '/estoque?condicao=usado&preco_ate=2500&bateria=85' },
    { rotulo: 'Usado', semEla: '/estoque?condicao=seminovo&preco_ate=2500&bateria=85' },
    { rotulo: 'Até R$ 2.500', semEla: '/estoque?condicao=seminovo&condicao=usado&bateria=85' },
    { rotulo: 'Bateria 85% ou mais', semEla: '/estoque?condicao=seminovo&condicao=usado&preco_ate=2500' },
  ]);
  const rotulo = (p: Record<string, string>) => etiquetasDosFiltros(lerFiltros(p))[0]?.rotulo;
  assert.equal(rotulo({ preco_de: '1000,50' }), 'A partir de R$ 1.000,50');
  assert.equal(rotulo({ preco_de: '1000', preco_ate: '2000' }), 'De R$ 1.000 a R$ 2.000');
  assert.equal(rotulo({ bateria: '100' }), 'Bateria 100%');
});

test('aviso de quem ficou de fora por falta de informação', () => {
  assert.equal(avisoDeFora({ total: 3, semPreco: 0, semBateria: 0 }), null);
  assert.equal(avisoDeFora({ total: 3, semPreco: 0, semBateria: 1 }), '1 sem bateria informada ficou de fora.');
  assert.equal(avisoDeFora({ total: 3, semPreco: 2, semBateria: 1 }), '2 sem preço e 1 sem bateria informada ficaram de fora.');
});
