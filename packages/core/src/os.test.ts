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

test('transições da OS: iguais às da migração 0024; entregue não sai do quadro', async () => {
  const { readFileSync } = await import('node:fs');
  const { TRANSICOES_OS, STATUS_OS, podeMudarOs } = await import('./os.ts');
  const sql = readFileSync(new URL('../../db/migrations/0024_os_quadro.sql', import.meta.url), 'utf8');
  const bloco = /-- transicoes_os:inicio([\s\S]*?)-- transicoes_os:fim/.exec(sql);
  assert.ok(bloco);
  const doBanco = new Set([...(bloco[1] ?? '').matchAll(/\('(\w+)',\s*'(\w+)'\)/g)].map((m) => `${m[1]}>${m[2]}`));
  const doCodigo = new Set(STATUS_OS.flatMap((de) => TRANSICOES_OS[de].map((para) => `${de}>${para}`)));
  assert.deepEqual([...doBanco].sort(), [...doCodigo].sort());
  assert.equal(STATUS_OS.some((s) => podeMudarOs(s, 'entregue')), false);
  assert.deepEqual(TRANSICOES_OS.entregue, []);
  // cancelada só pela função do banco, e não sai de lá
  assert.equal(STATUS_OS.some((s) => podeMudarOs(s, 'cancelada')), false);
  assert.deepEqual(TRANSICOES_OS.cancelada, []);
});

test('cancelar OS: antes de entregar, sem sinal guardado, com motivo', async () => {
  const { bloqueioDoCancelamento, lerMotivoCancelamento, osEncerrada } = await import('./os.ts');
  assert.equal(bloqueioDoCancelamento('orcamento', false), null);
  assert.equal(bloqueioDoCancelamento('pronto', false), null);
  assert.equal(bloqueioDoCancelamento('sem_conserto', false), null);
  assert.match(bloqueioDoCancelamento('em_reparo', true)!, /Devolva o sinal/);
  assert.match(bloqueioDoCancelamento('entregue', false)!, /garantia/);
  assert.match(bloqueioDoCancelamento('cancelada', false)!, /já foi cancelada/);
  assert.equal(lerMotivoCancelamento('  Aberta   em duplicidade '), 'Aberta em duplicidade');
  assert.throws(() => lerMotivoCancelamento('   '), (e: unknown) => e instanceof Error && /Diga por que/.test(e.message));
  assert.throws(() => lerMotivoCancelamento('x'.repeat(301)));
  assert.deepEqual([osEncerrada('entregue'), osEncerrada('cancelada'), osEncerrada('pronto')], [true, true, false]);
});
