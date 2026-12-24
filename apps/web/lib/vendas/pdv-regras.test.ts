import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKLIST_TROCA, type Checklist } from '@gestorcell/core';
import { barraDaVenda, contarChecklist, identificacaoDaTroca, notaDaForma, resumoDoTotal, separarDetalhe, textoRepasse, trocaMudou } from './pdv-regras.ts';

test('separarDetalhe: IMEI vira etiqueta formatada e o resto fica em texto', () => {
  assert.deepEqual(separarDetalhe('IMEI 490154203237518 · seminovo · bateria 89%'), { identificacao: '49 015420 323751 8', resto: 'seminovo · bateria 89%' });
  assert.deepEqual(separarDetalhe('Série F2LXK · usado'), { identificacao: 'F2LXK', resto: 'usado' });
  assert.deepEqual(separarDetalhe('IMEI pendente · novo'), { identificacao: null, resto: 'IMEI pendente · novo' });
  assert.deepEqual(separarDetalhe('Código 7891234567895'), { identificacao: null, resto: 'Código 7891234567895' });
});

test('identificacaoDaTroca: 15 dígitos ganham espaços; série fica igual', () => {
  assert.equal(identificacaoDaTroca(' 490154203237518 '), '49 015420 323751 8');
  assert.equal(identificacaoDaTroca('49 015420 323751 8'), '49 015420 323751 8');
  assert.equal(identificacaoDaTroca('F2LXK'), 'F2LXK');
});

test('resumoDoTotal: só mostra troca e desconto quando existem', () => {
  assert.equal(resumoDoTotal({ subtotal: 562980, troca: 150000, desconto: 2980 }), 'Itens R$ 5.629,80 · troca − R$ 1.500,00 · desconto − R$ 29,80');
  assert.equal(resumoDoTotal({ subtotal: 1990, troca: 0, desconto: 0 }), 'Itens R$ 19,90');
  assert.equal(resumoDoTotal({ subtotal: 1170000, troca: 0, desconto: 0, taxaRepassada: 42435 }), 'Itens R$ 11.700,00 · taxa do cartão + R$ 424,35');
});

test('contarChecklist: conta os itens ok', () => {
  const tudo = Object.fromEntries(CHECKLIST_TROCA.map((i) => [i.chave, true])) as Checklist;
  assert.equal(contarChecklist(tudo, CHECKLIST_TROCA), `Checklist ${CHECKLIST_TROCA.length}/${CHECKLIST_TROCA.length}`);
  assert.equal(contarChecklist({ ...tudo, tela: false }, CHECKLIST_TROCA), `Checklist ${CHECKLIST_TROCA.length - 1}/${CHECKLIST_TROCA.length}`);
});

test('notaDaForma: taxa só para quem vê lucro; crediário pede o cliente', () => {
  const base = { verTaxa: true, temCliente: true };
  assert.equal(notaDaForma({ ...base, forma: null }), 'Escolha como o cliente paga.');
  assert.equal(notaDaForma({ ...base, forma: 'credito', parcelas: 3, taxa: 8400, taxaBps: 420 }), 'Crédito em 3x: taxa da maquininha R$ 84,00 (4,2%), já descontada do lucro.');
  assert.equal(notaDaForma({ ...base, verTaxa: false, forma: 'credito', parcelas: 1, taxa: 8400, taxaBps: 420, maquininha: 'Loja' }), 'Crédito à vista na maquininha Loja.');
  assert.equal(notaDaForma({ ...base, forma: 'debito', taxa: 4510, taxaBps: 110 }), 'Débito: taxa da maquininha R$ 45,10 (1,1%), já descontada do lucro.');
  assert.equal(notaDaForma({ ...base, forma: 'credito', parcelas: 1, taxa: 42435, taxaBps: 350, repassada: true }), 'Crédito à vista: taxa da maquininha R$ 424,35 (3,5%), paga pelo cliente.');
  assert.equal(notaDaForma({ ...base, verTaxa: false, forma: 'debito' }), 'Débito.');
  assert.equal(notaDaForma({ ...base, temCliente: false, forma: 'crediario' }), 'Escolha o cliente: o crediário fica no nome dele.');
  assert.match(notaDaForma({ ...base, forma: 'dividir' }), /^Combine formas/);
});

test('trocaMudou: só pergunta ao fechar o painel quando há algo a perder', () => {
  const vazia = { modeloTexto: '', imei: '', condicao: 'usado', bateria: '', valorTexto: '', observacao: '', checklist: { conta: false, tela: false } };
  assert.equal(trocaMudou(vazia, vazia), false);
  assert.equal(trocaMudou(vazia, { ...vazia, imei: '  ' }), false);
  assert.equal(trocaMudou(vazia, { ...vazia, checklist: { conta: true, tela: false } }), true);
  const lancada = { ...vazia, modeloTexto: 'iPhone 11 64 GB Preto', imei: '490154203237518', valorTexto: '1.200,00', checklist: { conta: true, tela: false } };
  assert.equal(trocaMudou(lancada, { ...lancada, checklist: { tela: false, conta: true } }), false);
  assert.equal(trocaMudou(lancada, { ...lancada, checklist: { conta: true } }), false);
  for (const [campo, valor] of Object.entries({ modeloTexto: 'iPhone 12', imei: 'F2LXK', condicao: 'seminovo', bateria: '81', valorTexto: '1.100,00', observacao: 'riscos' })) {
    assert.equal(trocaMudou(lancada, { ...lancada, [campo]: valor }), true, campo);
  }
});

test('barraDaVenda: Cobrar, o que falta e Finalizar', () => {
  const base = { total: 299980, escolheu: true, formas: ['Pix'], restante: 0, troco: 0, pronta: true, pendencias: [null] };
  const limpo = (b: ReturnType<typeof barraDaVenda>) => JSON.parse(JSON.stringify(b).replace(/\u00a0/g, ' '));
  assert.deepEqual(limpo(barraDaVenda({ ...base, escolheu: false, formas: [], restante: 299980, pronta: false })), { modo: 'cobrar', rotulo: 'Total', valor: 'R$ 2.999,80', aviso: null });
  assert.deepEqual(limpo(barraDaVenda({ ...base, total: null, escolheu: false, formas: [], pronta: false })), { modo: 'cobrar', rotulo: 'Total', valor: '—', aviso: null });
  assert.deepEqual(limpo(barraDaVenda(base)), { modo: 'finalizar', rotulo: 'Pix', valor: 'R$ 2.999,80', aviso: null });
  assert.deepEqual(limpo(barraDaVenda({ ...base, formas: ['Pix', 'Crédito 3x'] })), { modo: 'finalizar', rotulo: '2 formas', valor: 'R$ 2.999,80', aviso: null });
  assert.deepEqual(limpo(barraDaVenda({ ...base, formas: ['Dinheiro'], troco: 20 })), { modo: 'finalizar', rotulo: 'Dinheiro · R$ 2.999,80', valor: 'Troco R$ 0,20', aviso: null });
  assert.deepEqual(limpo(barraDaVenda({ ...base, restante: 199980, pronta: false })), { modo: 'falta', rotulo: 'Falta', valor: 'R$ 1.999,80', aviso: null, onde: 'pagamento' });
  // a primeira pendência é a que aparece
  assert.deepEqual(limpo(barraDaVenda({ ...base, formas: ['Crediário 3x'], pronta: false, pendencias: [null, { onde: 'cliente', aviso: 'Escolha o cliente.' }, { onde: 'limite', aviso: 'Sem limite.' }] })),
    { modo: 'falta', rotulo: 'Crediário 3x', valor: 'R$ 2.999,80', aviso: 'Escolha o cliente.', onde: 'cliente' });
});

test('barraDaVenda: a troca cobre tudo e a venda fecha sem escolher forma', () => {
  const base = { total: 0, escolheu: false, formas: [], restante: 0, troco: 0, pronta: true, pendencias: [null] };
  assert.equal(barraDaVenda(base).modo, 'finalizar');
  assert.equal(barraDaVenda({ ...base, pronta: false, pendencias: [{ onde: 'cliente' as const, aviso: 'Escolha o cliente.' }] }).modo, 'falta');
});

test('textoRepasse: diz quanto o cliente paga a mais e só mostra o que a loja recebe a quem vê o lucro', () => {
  const r = { marcada: true, cobrado: 1212435, acrescimo: 42435, dividido: false };
  assert.equal(textoRepasse({ ...r, marcada: false }), 'Marcando, o cliente paga R$ 424,35 a mais.');
  assert.equal(textoRepasse(r), 'O cliente paga R$ 424,35 a mais.');
  assert.equal(textoRepasse({ ...r, recebe: 1170000 }), 'O cliente paga R$ 424,35 a mais. A loja recebe R$ 11.700,00.');
  assert.equal(textoRepasse({ ...r, recebe: 1170000, dividido: true }), 'Passe R$ 12.124,35 na maquininha: R$ 424,35 a mais.');
});
