import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assinaturaDoAviso, diaEmSaoPaulo, eventoParaBanco, fimDoTesteParaCheckout, tratarAviso,
  type AssinaturaStripe, type AvisoStripe, type DependenciasAviso, type EventoParaBanco,
} from './regras.ts';

const aviso = (type: string, object: Record<string, unknown>, id = 'evt_1'): AvisoStripe => ({ id, type, data: { object } });
const assinatura = (o: Partial<AssinaturaStripe> = {}): AssinaturaStripe => ({
  id: 'sub_1', status: 'active', customer: 'cus_1', trial_end: null, items: { data: [{ price: { unit_amount: 5990 } }] }, ...o,
});

test('assinaturaDoAviso: acha a assinatura em cada tipo de aviso', () => {
  assert.equal(assinaturaDoAviso(aviso('customer.subscription.updated', { id: 'sub_9' })), 'sub_9');
  assert.equal(assinaturaDoAviso(aviso('customer.subscription.deleted', { id: 'sub_9' })), 'sub_9');
  assert.equal(assinaturaDoAviso(aviso('checkout.session.completed', { mode: 'subscription', subscription: 'sub_8' })), 'sub_8');
  assert.equal(assinaturaDoAviso(aviso('checkout.session.completed', { mode: 'payment', subscription: null })), null);
  assert.equal(assinaturaDoAviso(aviso('invoice.paid', { parent: { subscription_details: { subscription: 'sub_7' } } })), 'sub_7');
  assert.equal(assinaturaDoAviso(aviso('invoice.payment_failed', { subscription: { id: 'sub_6' } })), 'sub_6');
  assert.equal(assinaturaDoAviso(aviso('invoice.paid', { parent: null })), null);
  assert.equal(assinaturaDoAviso(aviso('payment_method.attached', { id: 'pm_1' })), null);
});

test('diaEmSaoPaulo: o dia é o de São Paulo, não o de Greenwich', () => {
  // 2026-12-17 02:00 UTC = 2026-12-16 23:00 em São Paulo
  assert.equal(diaEmSaoPaulo(Date.parse('2026-12-17T02:00:00Z') / 1000), '2026-12-16');
  assert.equal(diaEmSaoPaulo(Date.parse('2026-12-17T03:00:00Z') / 1000), '2026-12-17');
});

test('eventoParaBanco: situação, fim do teste e preço vêm da assinatura lida agora', () => {
  const lida = new Date('2026-12-16T12:00:00Z');
  const e = aviso('customer.subscription.updated', { id: 'sub_1', status: 'past_due' });
  // o conteúdo do aviso (past_due) não conta: vale a leitura (active)
  assert.deepEqual(eventoParaBanco(e, assinatura(), lida), {
    eventoId: 'evt_1', tipo: 'customer.subscription.updated', lidaEm: lida, cliente: 'cus_1', assinatura: 'sub_1',
    situacao: 'ativa', testeAte: null, preco: 5990,
  });
  const teste = eventoParaBanco(e, assinatura({ status: 'trialing', trial_end: Date.parse('2026-12-21T02:59:59Z') / 1000, customer: { id: 'cus_2' } }), lida);
  assert.equal(teste?.situacao, 'em_teste');
  assert.equal(teste?.testeAte, '2026-12-20');
  assert.equal(teste?.cliente, 'cus_2');
  assert.equal(eventoParaBanco(e, assinatura({ status: 'incomplete' }), lida)?.situacao, null);
  assert.equal(eventoParaBanco(e, assinatura({ items: { data: [] } }), lida)?.preco, null);
  assert.equal(eventoParaBanco(e, assinatura({ customer: null }), lida), null);
});

test('fimDoTesteParaCheckout: mantém os dias grátis que faltam, se a Stripe aceitar (48 h)', () => {
  const agora = new Date('2026-12-16T15:00:00-03:00');
  assert.equal(fimDoTesteParaCheckout('2026-12-20', agora), Date.parse('2026-12-20T23:59:59-03:00') / 1000);
  assert.equal(fimDoTesteParaCheckout('2026-12-18', agora), Date.parse('2026-12-18T23:59:59-03:00') / 1000);
  assert.equal(fimDoTesteParaCheckout('2026-12-17', agora), null); // menos de 48 h
  assert.equal(fimDoTesteParaCheckout('2026-12-10', agora), null); // teste acabou
  assert.equal(fimDoTesteParaCheckout(null, agora), null);
  assert.equal(fimDoTesteParaCheckout('amanhã', agora), null);
});

function falsos(o: Partial<DependenciasAviso> = {}) {
  const gravados: EventoParaBanco[] = [];
  const lidas: string[] = [];
  const d: DependenciasAviso = {
    conferir: (corpo, cab) => { if (cab !== 'ok') throw new Error('assinatura errada'); return JSON.parse(corpo) as AvisoStripe; },
    lerAssinatura: async (id) => { lidas.push(id); return assinatura({ id }); },
    registrar: async (e) => { gravados.push(e); return gravados.filter((g) => g.eventoId === e.eventoId).length > 1 ? 'repetido' : 'aplicado'; },
    agora: () => new Date('2026-12-16T12:00:00Z'),
    ...o,
  };
  return { d, gravados, lidas };
}

test('tratarAviso: recusa aviso sem assinatura válida e não lê nem grava nada', async () => {
  const { d, gravados, lidas } = falsos();
  const corpo = JSON.stringify(aviso('customer.subscription.updated', { id: 'sub_1' }));
  assert.deepEqual(await tratarAviso(d, corpo, 'errada'), { status: 400, motivo: 'assinatura_invalida' });
  assert.deepEqual(await tratarAviso(d, corpo, null), { status: 400, motivo: 'assinatura_invalida' });
  assert.deepEqual([gravados.length, lidas.length], [0, 0]);
});

test('tratarAviso: lê a assinatura na Stripe e grava; repetido e de outro tipo não mudam nada', async () => {
  const { d, gravados, lidas } = falsos();
  const corpo = JSON.stringify(aviso('invoice.payment_failed', { parent: { subscription_details: { subscription: 'sub_5' } } }, 'evt_9'));
  assert.deepEqual(await tratarAviso(d, corpo, 'ok'), { status: 200, motivo: 'aplicado' });
  assert.deepEqual(await tratarAviso(d, corpo, 'ok'), { status: 200, motivo: 'repetido' });
  assert.deepEqual(lidas, ['sub_5', 'sub_5']);
  assert.equal(gravados[0]?.assinatura, 'sub_5');
  assert.deepEqual(await tratarAviso(d, JSON.stringify(aviso('charge.refunded', { id: 'ch_1' })), 'ok'), { status: 200, motivo: 'ignorado' });
  assert.equal(lidas.length, 2);
});

test('tratarAviso: a hora é marcada antes da leitura; erro na Stripe ou no banco sobe (a Stripe manda de novo)', async () => {
  const ordem: string[] = [];
  const { d } = falsos({
    agora: () => { ordem.push('hora'); return new Date(); },
    lerAssinatura: async (id) => { ordem.push('leitura'); return assinatura({ id }); },
  });
  await tratarAviso(d, JSON.stringify(aviso('customer.subscription.created', { id: 'sub_1' })), 'ok');
  assert.deepEqual(ordem, ['hora', 'leitura']);
  const corpo = JSON.stringify(aviso('customer.subscription.created', { id: 'sub_1' }));
  await assert.rejects(tratarAviso(falsos({ lerAssinatura: async () => { throw new Error('rede'); } }).d, corpo, 'ok'), /rede/);
  await assert.rejects(tratarAviso(falsos({ registrar: async () => { throw new Error('banco'); } }).d, corpo, 'ok'), /banco/);
});
