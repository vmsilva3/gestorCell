import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enderecoVendas, filtrosNoEndereco, lerBuscaVenda, lerFiltrosVendas, MAX_LOTES, textoResumo, voltarParaLista } from './filtros.ts';

const HOJE = '2026-12-23';
const ANA = '0a1b2c3d-1111-4222-8333-444455556666';
const ler = (query: string) => lerFiltrosVendas(Object.fromEntries(new URLSearchParams(query)), HOJE);

test('sem nada no endereço: vendas de hoje, todas as situações, primeiro lote', () => {
  assert.deepEqual(ler(''), {
    busca: { tipo: 'nenhuma' }, textoBusca: '', periodo: 'hoje', datas: { de: HOJE, ate: HOJE }, erroPeriodo: null,
    vendedor: null, situacao: 'todas', mostrar: 1,
  });
});

test('atalhos contam o dia de hoje: 7 dias é hoje e os 6 anteriores', () => {
  assert.deepEqual(ler('periodo=7d').datas, { de: '2026-12-17', ate: HOJE });
  assert.deepEqual(ler('periodo=30d').datas, { de: '2026-11-24', ate: HOJE });
  assert.deepEqual(lerFiltrosVendas({ periodo: '7d' }, '2027-01-03').datas, { de: '2026-12-28', ate: '2027-01-03' });
});

test('quem busca procura em todas as datas, a não ser que escolha o período', () => {
  assert.equal(ler('busca=Maria').periodo, 'todas');
  assert.equal(ler('busca=Maria').datas, null);
  assert.equal(ler('busca=Maria&periodo=7d').periodo, '7d');
  assert.equal(ler('busca=Maria&periodo=hoje').periodo, 'hoje');
  // Hoje como padrão não gruda na busca seguinte; atalho escolhido, sim
  assert.equal(enderecoVendas({ ...filtrosNoEndereco(ler('')), busca: 'Maria' }), '/vendas?busca=Maria');
  assert.equal(enderecoVendas({ ...filtrosNoEndereco(ler('periodo=7d')), busca: 'Maria' }), '/vendas?busca=Maria&periodo=7d');
  // e apagar a busca volta para Hoje
  assert.equal(enderecoVendas({ ...filtrosNoEndereco(ler('busca=Maria')), busca: '' }), '/vendas');
});

test('período escolhido: datas válidas passam; inválidas avisam e caem no mês', () => {
  assert.deepEqual(ler('periodo=datas&de=2026-11-01&ate=2026-11-30').datas, { de: '2026-11-01', ate: '2026-11-30' });
  assert.deepEqual(ler('periodo=datas'), { ...ler('periodo=datas'), datas: { de: '2026-12-01', ate: HOJE }, erroPeriodo: null });
  for (const q of ['de=2026-02-31', 'de=2026-13-45', 'de=0000-01-01', "de=';drop", 'de=2026-12-20&ate=2026-12-01', 'de=2020-01-01']) {
    const f = ler(`periodo=datas&${q}`);
    assert.deepEqual(f.datas, { de: '2026-12-01', ate: HOJE }, q);
    assert.ok(f.erroPeriodo, q);
  }
});

test('o que não existe volta ao padrão', () => {
  const f = ler('periodo=toString&situacao=constructor&vendedor=------------------------------------&mostrar=-4');
  assert.deepEqual([f.periodo, f.situacao, f.vendedor, f.mostrar], ['hoje', 'todas', null, 1]);
  assert.equal(ler('mostrar=999').mostrar, MAX_LOTES);
  assert.equal(ler('mostrar=0').mostrar, 1);
  assert.equal(ler(`vendedor=${ANA.toUpperCase()}`).vendedor, ANA);
  assert.equal(lerFiltrosVendas({ situacao: ['cancelada', 'x'] }, HOJE).situacao, 'cancelada');
});

test('busca: número da venda, IMEI ou cliente', () => {
  assert.deepEqual(lerBuscaVenda('VD 000007'), { tipo: 'venda', numero: 7 });
  assert.deepEqual(lerBuscaVenda('#12'), { tipo: 'venda', numero: 12 });
  assert.deepEqual(lerBuscaVenda('7'), { tipo: 'numero', numero: 7, imeiLike: null });
  assert.deepEqual(lerBuscaVenda('000007'), { tipo: 'numero', numero: 7, imeiLike: '%000007%' });
  assert.deepEqual(lerBuscaVenda('35 693803 564380 9'), { tipo: 'numero', numero: 356938035643809, imeiLike: '%356938035643809%' });
  assert.deepEqual(lerBuscaVenda('  Maria   Souza '), { tipo: 'texto', clienteLike: '%Maria Souza%', serialLike: '%MARIASOUZA%' });
  assert.deepEqual(lerBuscaVenda('Ana'), { tipo: 'texto', clienteLike: '%Ana%', serialLike: null });
  assert.deepEqual(lerBuscaVenda('100%'), { tipo: 'texto', clienteLike: '%100\\%%', serialLike: '%100\\%%' });
  assert.deepEqual(lerBuscaVenda('\u0000 '), { tipo: 'nenhuma' });
  assert.equal(ler('busca=Ma%00ria').textoBusca, 'Ma ria');
});

test('endereço guarda só o que não é padrão e lê de volta igual', () => {
  assert.equal(enderecoVendas({ periodo: 'hoje', situacao: 'todas', mostrar: 1 }), '/vendas');
  const cheio = `busca=Maria&periodo=datas&de=2026-11-01&ate=2026-11-30&vendedor=${ANA}&situacao=cancelada`;
  assert.equal(enderecoVendas(filtrosNoEndereco(ler(cheio))), `/vendas?${cheio}`);
  // as datas só valem no período escolhido
  assert.equal(enderecoVendas({ periodo: '7d', de: '2026-11-01', ate: '2026-11-30' }), '/vendas?periodo=7d');
});

test('voltar da venda refaz a lista e nunca sai de /vendas', () => {
  assert.equal(voltarParaLista(undefined, HOJE), '/vendas');
  assert.equal(voltarParaLista('periodo=7d&mostrar=3', HOJE), '/vendas?periodo=7d&mostrar=3');
  assert.equal(voltarParaLista('https://exemplo.com.br/?periodo=x', HOJE), '/vendas');
});

test('resumo: cancelada contada à parte, singular e plural', () => {
  assert.equal(textoResumo({ concluidas: 3, canceladas: 1 }, ler('')), '3 vendas hoje · 1 cancelada');
  assert.equal(textoResumo({ concluidas: 1, canceladas: 0 }, ler('periodo=7d')), '1 venda nos últimos 7 dias');
  assert.equal(textoResumo({ concluidas: 1200, canceladas: 2 }, ler('busca=x')), '1.200 vendas em todas as datas · 2 canceladas');
  assert.equal(textoResumo({ concluidas: 0, canceladas: 2 }, ler('situacao=cancelada&periodo=30d')), '2 vendas canceladas nos últimos 30 dias');
  assert.equal(textoResumo({ concluidas: 2, canceladas: 0 }, ler('periodo=datas&de=2026-11-01&ate=2026-11-30')), '2 vendas de 01/11/2026 a 30/11/2026');
  assert.equal(textoResumo({ concluidas: 2, canceladas: 0 }, ler('periodo=datas&de=2026-11-05&ate=2026-11-05')), '2 vendas em 05/11/2026');
});
