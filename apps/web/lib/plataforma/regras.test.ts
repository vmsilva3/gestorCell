import { test } from 'node:test';
import assert from 'node:assert/strict';
import { botaoCortesia, grupoDaLoja, textoAssinatura, type LojaParaGrupo } from './regras.ts';

const AGORA = new Date('2026-12-17T12:00:00-03:00');
const base: LojaParaGrupo = { situacao: 'liberada', criado_em: '2026-12-10T10:00:00-03:00', assinatura: 'em_teste', teste_ate: '2026-12-16', paga_stripe: false };
const loja = (l: Partial<LojaParaGrupo>) => ({ ...base, ...l });

test('grupo: esperando e recusada primeiro; cortesia antes da data; 30 dias separa novas das demais', () => {
  assert.equal(grupoDaLoja(loja({ situacao: 'aguardando' }), AGORA), 'esperando');
  assert.equal(grupoDaLoja(loja({ situacao: 'recusada', assinatura: 'cortesia' }), AGORA), 'recusadas');
  assert.equal(grupoDaLoja(loja({ assinatura: 'cortesia' }), AGORA), 'cortesia');
  assert.equal(grupoDaLoja(loja({}), AGORA), 'novas');
  assert.equal(grupoDaLoja(loja({ criado_em: '2026-11-01T10:00:00-03:00', assinatura: 'ativa' }), AGORA), 'demais');
});

test('texto da assinatura', () => {
  assert.equal(textoAssinatura(loja({})), 'Teste grátis até 16/12');
  assert.equal(textoAssinatura(loja({ paga_stripe: true })), 'Teste grátis até 16/12, com cartão');
  assert.equal(textoAssinatura(loja({ assinatura: 'cortesia' })), 'Cortesia: não paga');
  assert.equal(textoAssinatura(loja({ assinatura: null })), 'Sem assinatura');
});

test('cortesia: tira de quem tem; não dá a quem paga pela Stripe (a não ser cancelada)', () => {
  assert.equal(botaoCortesia(loja({ assinatura: 'cortesia' })), 'tirar');
  assert.equal(botaoCortesia(loja({})), 'dar');
  assert.equal(botaoCortesia(loja({ assinatura: 'sem_assinatura' })), 'dar');
  assert.equal(botaoCortesia(loja({ assinatura: 'ativa', paga_stripe: true })), null);
  assert.equal(botaoCortesia(loja({ assinatura: 'em_teste', paga_stripe: true })), null);
  assert.equal(botaoCortesia(loja({ assinatura: 'cancelada', paga_stripe: true })), 'dar');
});
