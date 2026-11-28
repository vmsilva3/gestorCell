import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKLIST_TROCA, conferirTroca, lerChecklist, problemasDoChecklist, termoDaTroca } from './troca.ts';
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
