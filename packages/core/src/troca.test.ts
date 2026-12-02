import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKLIST_TROCA, conferirTroca, lerChecklist, problemasDoChecklist, termoDaCompra, termoDaTroca } from './troca.ts';
import { ErroDominio } from './erros.ts';

const tudoOk = Object.fromEntries(CHECKLIST_TROCA.map((i) => [i.chave, true]));

test('checklist: só true conta como ok; problemas listados pelo rótulo', () => {
  const c = lerChecklist({ ...tudoOk, tela: false, cameras: 'sim', extra: true });
  assert.equal(c.tela, false);
  assert.equal(c.cameras, false);
  assert.equal('extra' in c, false);
  assert.deepEqual(problemasDoChecklist(c), ['Tela sem trincas, manchas ou toque falhando', 'Câmeras frontal e traseira']);
});

test('troca: conta vinculada bloqueia; valor precisa ser maior que zero', () => {
  assert.doesNotThrow(() => conferirTroca({ valor: 150000, checklist: lerChecklist(tudoOk) }));
  assert.throws(() => conferirTroca({ valor: 150000, checklist: lerChecklist({ ...tudoOk, conta: false }) }),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'TROCA_BLOQUEADA');
  assert.throws(() => conferirTroca({ valor: 0, checklist: lerChecklist(tudoOk) }), (e: unknown) => e instanceof ErroDominio && e.codigo === 'TROCA_SEM_VALOR');
});

test('termo da troca: cliente, CPF (ou espaço para escrever), aparelho e valor', () => {
  const t = termoDaTroca({ loja: 'Loja X', cliente: 'Maria Souza', documento: '529.982.247-25', aparelho: 'iPhone 11 64 GB Preto', identificacao: 'IMEI 356938035643809', valor: 150000 });
  assert.match(t[0]!, /^Eu, Maria Souza, CPF 529\.982\.247-25, entrego à Loja X o aparelho iPhone 11 64 GB Preto \(IMEI 356938035643809\) .* R\$ 1\.500,00\.$/);
  assert.match(termoDaTroca({ loja: 'L', cliente: 'J', documento: null, aparelho: 'A', identificacao: 'S', valor: 1 })[0]!, /CPF _+/);
  assert.equal(t.length, 3);
});

test('termo da compra do cliente: CPF, aparelhos, valor e forma; plural quando há mais de um', () => {
  const um = termoDaCompra({ loja: 'Loja X', cliente: 'João Lima', documento: '529.982.247-25', aparelhos: [{ aparelho: 'iPhone 12 64 GB Branco', identificacao: 'IMEI 356938035643809' }], valor: 120000, forma: 'pix' });
  assert.match(um[0]!, /^Eu, João Lima, CPF 529\.982\.247-25, vendo à Loja X o aparelho iPhone 12 64 GB Branco \(IMEI 356938035643809\), pelo valor total de R\$ 1\.200,00, recebido por Pix\.$/);
  assert.match(um[1]!, /o aparelho é meu/);
  const dois = termoDaCompra({ loja: 'L', cliente: 'J', documento: '1', aparelhos: [{ aparelho: 'A', identificacao: 'S1' }, { aparelho: 'B', identificacao: 'S2' }], valor: 1, forma: 'dinheiro' });
  assert.match(dois[0]!, /os aparelhos A \(S1\); B \(S2\).*em dinheiro\.$/);
  assert.match(dois[1]!, /os aparelhos são meus/);
});
