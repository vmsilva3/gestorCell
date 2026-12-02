import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diasRestantes, fimDaGarantia, hojeNoFuso, progressoGarantia } from './garantia.ts';
import { ErroDominio } from './erros.ts';
import { PERFIS_PADRAO, TODAS_PERMISSOES, pode } from './permissoes.ts';

test('fim da garantia conta o dia da venda', () => {
  assert.equal(fimDaGarantia('2026-11-14', 90), '2027-02-11');
  assert.equal(fimDaGarantia('2026-11-14', 1), '2026-11-14');
  assert.equal(fimDaGarantia('2024-02-28', 2), '2024-02-29');
  assert.throws(() => fimDaGarantia('2026-11-14', -1), ErroDominio);
});

test('dias restantes', () => {
  const fim = fimDaGarantia('2026-11-14', 90);
  assert.equal(diasRestantes(fim, '2026-11-14'), 90);
  assert.equal(diasRestantes(fim, '2026-11-21'), 83);
  assert.equal(diasRestantes(fim, fim), 1);
  assert.equal(diasRestantes(fim, '2027-03-01'), 0);
});

test('datas inválidas', () => {
  for (const d of ['2026-02-30', '2026-13-01', '21/11/2026', '']) assert.throws(() => diasRestantes(d, '2026-01-01'), ErroDominio, d);
});

test('hoje no fuso de São Paulo, perto da meia-noite UTC', () => {
  assert.equal(hojeNoFuso(new Date('2026-11-22T01:30:00Z')), '2026-11-21');
  assert.equal(hojeNoFuso(new Date('2026-11-22T03:30:00Z')), '2026-11-22');
});

test('perfis padrão', () => {
  assert.equal(PERFIS_PADRAO.dono.permissoes.length, TODAS_PERMISSOES.length);
  assert.equal(pode(PERFIS_PADRAO.gerente.permissoes, 'config.assinatura'), false);
  assert.equal(pode(PERFIS_PADRAO.vendedor.permissoes, 'dados.custo_lucro'), false);
  assert.equal(pode(PERFIS_PADRAO.vendedor.permissoes, 'venda.criar'), true);
  assert.equal(pode(PERFIS_PADRAO.tecnico.permissoes, 'venda.criar'), false);
});

test('progresso da garantia para a barra da ficha', () => {
  // 90 dias: de 14/11/2026 a 11/02/2027
  const fim = fimDaGarantia('2026-11-14', 90);
  assert.deepEqual(progressoGarantia('2026-11-14', fim, '2026-11-14'), { restantes: 90, usadoBps: 0 });
  assert.deepEqual(progressoGarantia('2026-11-14', fim, '2026-11-21'), { restantes: 83, usadoBps: 778 });
  assert.deepEqual(progressoGarantia('2026-11-14', fim, fim), { restantes: 1, usadoBps: 9889 });
  assert.deepEqual(progressoGarantia('2026-11-14', fim, '2027-03-01'), { restantes: 0, usadoBps: 10000 });
});
