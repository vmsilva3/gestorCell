import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERFIS_PADRAO } from '@gestorcell/core';
import {
  aceitaPelaLoja, aceitouNoFormulario, faltaAceite, ipDaRequisicao, lerAceiteGuardado, navegadorDaRequisicao, novoAceite, VERSAO_TERMOS,
} from './regras.ts';

const agora = new Date('2026-12-04T15:00:00.000Z');

test('só a caixa marcada conta como aceite', () => {
  assert.equal(aceitouNoFormulario('sim'), true);
  for (const v of [null, undefined, '', 'on', 'nao', 'SIM', true]) assert.equal(aceitouNoFormulario(v), false);
});

test('novo aceite leva a versão em vigor e a hora do servidor', () => {
  assert.deepEqual(novoAceite(agora), { versao: VERSAO_TERMOS, aceito_em: '2026-12-04T15:00:00.000Z' });
  assert.match(VERSAO_TERMOS, /^\d{4}-\d{2}-\d{2}$/);
});

test('aceite guardado no login: só o da versão em vigor, com data válida e não futura', () => {
  const bom = { loja: 'X', termos: { versao: VERSAO_TERMOS, aceito_em: '2026-12-03T10:00:00Z' } };
  assert.deepEqual(lerAceiteGuardado(bom, agora), { versao: VERSAO_TERMOS, aceito_em: '2026-12-03T10:00:00.000Z' });
  assert.equal(lerAceiteGuardado({ termos: { versao: '2020-01-01', aceito_em: '2026-12-03T10:00:00Z' } }, agora), null);
  assert.equal(lerAceiteGuardado({ termos: { versao: VERSAO_TERMOS, aceito_em: 'ontem' } }, agora), null);
  assert.equal(lerAceiteGuardado({ termos: { versao: VERSAO_TERMOS, aceito_em: '2026-12-05T10:00:00Z' } }, agora), null);
  assert.equal(lerAceiteGuardado({ termos: { versao: VERSAO_TERMOS } }, agora), null);
  for (const m of [null, undefined, 'x', {}, { termos: 'sim' }]) assert.equal(lerAceiteGuardado(m, agora), null);
});

test('IP e navegador da requisição para o registro do aceite', () => {
  assert.equal(ipDaRequisicao('200.1.2.3, 10.0.0.1', null), '200.1.2.3');
  assert.equal(ipDaRequisicao(null, '2804:14c::1'), '2804:14c::1');
  assert.equal(ipDaRequisicao('<script>', null), null);
  assert.equal(ipDaRequisicao(null, null), null);
  assert.equal(navegadorDaRequisicao('  Mozilla/5.0  '), 'Mozilla/5.0');
  assert.equal(navegadorDaRequisicao('a'.repeat(400))?.length, 300);
  assert.equal(navegadorDaRequisicao(''), null);
});

test('datas do aceite e da versão no formato brasileiro (horário de Brasília)', async () => {
  const { dataDoAceite, versaoPorExtenso } = await import('./regras.ts');
  assert.equal(dataDoAceite('2026-12-04T02:00:00.000Z'), '03/12/2026');
  assert.equal(versaoPorExtenso('2026-12-04'), '04/12/2026');
});

test('próximo acesso: só quem cuida da assinatura aceita pela loja', () => {
  assert.equal(aceitaPelaLoja(PERFIS_PADRAO.dono.permissoes), true);
  for (const p of ['gerente', 'vendedor', 'tecnico'] as const) assert.equal(aceitaPelaLoja(PERFIS_PADRAO[p].permissoes), false, p);
  assert.equal(aceitaPelaLoja(['inicio.ver', 'config.assinatura']), true);
});

test('falta aceite até a loja ter os dois documentos da versão em vigor', () => {
  assert.equal(faltaAceite([]), true);
  assert.equal(faltaAceite(['termos']), true);
  assert.equal(faltaAceite(['privacidade']), true);
  assert.equal(faltaAceite(['privacidade', 'termos']), false);
});
