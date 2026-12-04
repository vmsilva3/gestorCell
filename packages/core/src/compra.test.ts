import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirCompraCliente, motivoNaoDesfazCompra, termoDaCompra } from './compra.ts';
import { CHECKLIST_TROCA, lerChecklist } from './troca.ts';
import { ErroDominio } from './erros.ts';
import { checklistPadrao } from './checklist.ts';

const itens = checklistPadrao('troca');
const tudoOk = lerChecklist(Object.fromEntries(CHECKLIST_TROCA.map((i) => [i.chave, true])), itens);

test('compra de cliente: conta vinculada em qualquer aparelho bloqueia; valor maior que zero', () => {
  assert.doesNotThrow(() => conferirCompraCliente({ total: 120000, checklists: [tudoOk, { ...tudoOk, tela: false }], itens }));
  assert.throws(() => conferirCompraCliente({ total: 120000, checklists: [tudoOk, { ...tudoOk, conta: false }], itens }),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'COMPRA_BLOQUEADA' && /aparelho 2/.test(e.message));
  assert.throws(() => conferirCompraCliente({ total: 120000, checklists: [{ ...tudoOk, conta: false }], itens }),
    (e: unknown) => e instanceof ErroDominio && !/aparelho \d/.test(e.message));
  assert.throws(() => conferirCompraCliente({ total: 0, checklists: [tudoOk], itens }), (e: unknown) => e instanceof ErroDominio && e.codigo === 'COMPRA_SEM_VALOR');
});

test('termo da compra: CPF, aparelho, valor, forma e avaliação sem problemas', () => {
  const t = termoDaCompra({ loja: 'Loja X', cliente: 'João Lima', documento: '529.982.247-25',
    aparelhos: [{ aparelho: 'iPhone 12 64 GB Branco', identificacao: 'IMEI 356938035643809' }], valor: 120000, forma: 'pix' });
  assert.equal(t[0], 'Eu, João Lima, CPF 529.982.247-25, vendo à Loja X o aparelho iPhone 12 64 GB Branco (IMEI 356938035643809), pelo valor total de R$ 1.200,00, recebido por Pix.');
  assert.match(t[1]!, /sem problemas apontados/);
  assert.match(t[2]!, /o aparelho é meu/);
  assert.equal(t.length, 4);
});

test('termo da compra: plural e problemas da avaliação por aparelho', () => {
  const t = termoDaCompra({ loja: 'L', cliente: 'J', documento: '1', valor: 1, forma: 'dinheiro', aparelhos: [
    { aparelho: 'A', identificacao: 'S1', problemas: ['Tela sem trincas, manchas ou toque falhando'] },
    { aparelho: 'B', identificacao: 'S2', problemas: [] },
  ] });
  assert.match(t[0]!, /os aparelhos A \(S1\); B \(S2\).*em dinheiro\.$/);
  assert.equal(t[1], 'Na avaliação, foram apontados: A: Tela sem trincas, manchas ou toque falhando.');
  assert.match(t[2]!, /os aparelhos são meus/);
});

test('desfazer compra: só com o caixa aberto e os aparelhos parados no estoque', () => {
  assert.equal(motivoNaoDesfazCompra({ desfeita: false, caixaAberto: true, status: ['em_revisao', 'disponivel'] }), null);
  assert.match(motivoNaoDesfazCompra({ desfeita: true, caixaAberto: true, status: ['em_revisao'] })!, /já foi desfeita/);
  assert.match(motivoNaoDesfazCompra({ desfeita: false, caixaAberto: false, status: ['em_revisao'] })!, /caixa/);
  assert.match(motivoNaoDesfazCompra({ desfeita: false, caixaAberto: true, status: ['disponivel', 'vendido'] })!, /vendido/);
});
