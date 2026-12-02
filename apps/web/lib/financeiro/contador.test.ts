import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarCsv } from '@gestorcell/core';
import { CABECALHO_CONTADOR, linhasContador } from './contador.ts';

test('pagamentos e recebimentos em colunas separadas, com total', () => {
  const l = linhasContador([
    { data: '05/11/2026', tipo: 'pagar', descricao: 'Aluguel (1/12)', categoria: 'Aluguel', natureza: 'fixa', pessoa: null, documento: null, vencimento: '05/11/2026', valor: 150000 },
    { data: '06/11/2026', tipo: 'receber', descricao: 'Venda VD 000001 · Crediário 1/2', categoria: 'Crediário', natureza: 'variavel', pessoa: 'Maria', documento: null, vencimento: '06/11/2026', valor: 995 },
  ]);
  assert.equal(l.length, 4);
  assert.deepEqual(l[0]!.slice(0, 2), ['05/11/2026', 'Pagamento']);
  assert.deepEqual(l[0]!.slice(8), [null, { centavos: 150000 }]);
  assert.deepEqual(l[1]!.slice(8), [{ centavos: 995 }, null]);
  assert.deepEqual(l[3], ['Total', null, null, null, null, null, null, null, { centavos: 995 }, { centavos: 150000 }]);
  const csv = gerarCsv(CABECALHO_CONTADOR, l);
  assert.match(csv, /Data;Tipo;Descrição/);
  assert.match(csv, /;1500,00\r\n/);
});

test('sem movimento, só o total zerado', () => {
  assert.deepEqual(linhasContador([]), [[], ['Total', null, null, null, null, null, null, null, { centavos: 0 }, { centavos: 0 }]]);
});
