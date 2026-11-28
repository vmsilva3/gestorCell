import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerChecklistOs, lerPadrao, termoEntradaOs } from './os.ts';
import { ErroDominio } from './erros.ts';

test('checklist de entrada: ok, problema ou não testado', () => {
  const c = lerChecklistOs({ liga: 'ok', tela: 'problema', toque: 'qualquer', extra: 'ok' });
  assert.equal(c.liga, 'ok');
  assert.equal(c.tela, 'problema');
  assert.equal(c.toque, 'nao_testado');
  assert.equal(c.molhado, 'nao_testado');
  assert.equal('extra' in c, false);
});

test('padrão de desbloqueio: 4 a 9 pontos sem repetir', () => {
  assert.equal(lerPadrao('1 4 7 8 9'), '1-4-7-8-9');
  assert.equal(lerPadrao('1478'), '1-4-7-8');
  assert.throws(() => lerPadrao('147'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PADRAO_INVALIDO');
  assert.throws(() => lerPadrao('1-4-1-7'), ErroDominio);
});

test('termo de entrada com o risco informado ou o texto padrão', () => {
  assert.match(termoEntradaOs({ loja: 'Loja X', risco: 'Tela pode trincar ao abrir', diasRetirada: 90 })[1]!, /Tela pode trincar ao abrir$/);
  assert.match(termoEntradaOs({ loja: 'Loja X', risco: null, diasRetirada: 90 })[1]!, /Todo reparo tem risco/);
  assert.match(termoEntradaOs({ loja: 'L', risco: null, diasRetirada: 90 })[3]!, /90 dias/);
});
