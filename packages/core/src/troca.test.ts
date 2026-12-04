import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKLIST_TROCA, conferirTroca, lerChecklist, precoDaTroca, problemasDoChecklist, termoDaTroca } from './troca.ts';
import { MARGENS_ALVO_PADRAO } from './margem-alvo.ts';
import { ErroDominio } from './erros.ts';
import { checklistPadrao } from './checklist.ts';

const itens = checklistPadrao('troca');

const tudoOk = Object.fromEntries(CHECKLIST_TROCA.map((i) => [i.chave, true]));

test('checklist: só true conta como ok; problemas listados pelo rótulo', () => {
  const c = lerChecklist({ ...tudoOk, tela: false, cameras: 'sim', extra: true }, itens);
  assert.equal(c.tela, false);
  assert.equal(c.cameras, false);
  assert.equal('extra' in c, false);
  assert.deepEqual(problemasDoChecklist(c, itens), ['Tela sem trincas, manchas ou toque falhando', 'Câmeras frontal e traseira']);
});

test('troca: conta vinculada bloqueia; valor precisa ser maior que zero', () => {
  assert.doesNotThrow(() => conferirTroca({ valor: 150000, checklist: lerChecklist(tudoOk, itens), itens }));
  assert.throws(() => conferirTroca({ valor: 150000, checklist: lerChecklist({ ...tudoOk, conta: false }, itens), itens }),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'TROCA_BLOQUEADA');
  assert.throws(() => conferirTroca({ valor: 0, checklist: lerChecklist(tudoOk, itens), itens }), (e: unknown) => e instanceof ErroDominio && e.codigo === 'TROCA_SEM_VALOR');
});

test('termo da troca: cliente, CPF (ou espaço para escrever), aparelho e valor', () => {
  const t = termoDaTroca({ loja: 'Loja X', cliente: 'Maria Souza', documento: '529.982.247-25', aparelho: 'iPhone 11 64 GB Preto', identificacao: 'IMEI 356938035643809', valor: 150000 });
  assert.match(t[0]!, /^Eu, Maria Souza, CPF 529\.982\.247-25, entrego à Loja X o aparelho iPhone 11 64 GB Preto \(IMEI 356938035643809\) .* R\$ 1\.500,00\.$/);
  assert.match(termoDaTroca({ loja: 'L', cliente: 'J', documento: null, aparelho: 'A', identificacao: 'S', valor: 1 })[0]!, /CPF _+/);
  assert.equal(t.length, 3);
});

test('checklist da loja: registro antigo mostra só o que foi conferido nele', () => {
  assert.deepEqual(problemasDoChecklist({ conta: true, tela: false }, itens), ['Tela sem trincas, manchas ou toque falhando']);
  assert.deepEqual(problemasDoChecklist({}, itens), []);
});

test('troca: item próprio obrigatório bloqueia; desligado não conta', () => {
  const comCaixa = [...itens, { chave: 'p1', rotulo: 'Caixa original', obrigatorio: true, ativo: true, padrao: false }];
  assert.throws(() => conferirTroca({ valor: 1000, checklist: lerChecklist(tudoOk, comCaixa), itens: comCaixa }),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'TROCA_BLOQUEADA' && /Caixa original/.test(e.message));
  const desligado = comCaixa.map((i) => (i.chave === 'p1' ? { ...i, ativo: false } : i));
  assert.doesNotThrow(() => conferirTroca({ valor: 1000, checklist: lerChecklist(tudoOk, desligado), itens: desligado }));
});

test('preço da troca: margem-alvo da condição sobre o valor pago, arredondado para cima de R$ 10', () => {
  const margens = { ...MARGENS_ALVO_PADRAO, seminovo: 2500, usado: 3000 };
  // 1.850,00 / (1 - 25%) = 2.466,67 → 2.470,00
  assert.equal(precoDaTroca(185000, 'seminovo', margens), 247000);
  // 1.850,00 / (1 - 30%) = 2.642,86 → 2.650,00
  assert.equal(precoDaTroca(185000, 'usado', margens), 265000);
  // conta exata não sobe
  assert.equal(precoDaTroca(150000, 'seminovo', margens), 200000);
  assert.throws(() => precoDaTroca(0, 'usado', margens), (e: unknown) => e instanceof ErroDominio && e.codigo === 'TROCA_SEM_VALOR');
  assert.throws(() => precoDaTroca(10.5, 'usado', margens), ErroDominio);
});
