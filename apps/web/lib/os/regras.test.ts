import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from '@gestorcell/core';
import { lerNovaOs } from './regras.ts';

const C = '11111111-1111-4111-8111-111111111111';
const DEF = ['Tela quebrada', 'Bateria'];
const codigo = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;
const base = { clienteId: C, aparelho: 'iPhone 11 64 GB Preto', defeitos: ['Tela quebrada'] };

test('nova OS: defeitos só da lista, IMEI conferido, padrão normalizado', () => {
  const os = lerNovaOs({ ...base, imei: '35 693803 564380 9', defeitos: ['Tela quebrada', 'Inventado'], senhaTipo: 'padrao', senhaValor: '1 4 7 8 9',
    checklist: { liga: 'ok', tela: 'problema' }, previsao: '2026-12-02' }, DEF, '2026-11-28');
  assert.equal(os.imei, '356938035643809');
  assert.deepEqual(os.defeitos, ['Tela quebrada']);
  assert.deepEqual(os.senha, { tipo: 'padrao', valor: '1-4-7-8-9' });
  assert.equal(os.checklist.tela, 'problema');
  assert.equal(os.tipo, 'nova');
});

test('erros: sem cliente, sem aparelho, sem defeito nem relato, senha vazia, garantia sem origem, previsão passada', () => {
  assert.throws(() => lerNovaOs({ ...base, clienteId: 'x' }, DEF, '2026-11-28'), codigo('OS_SEM_CLIENTE'));
  assert.throws(() => lerNovaOs({ ...base, aparelho: ' ' }, DEF, '2026-11-28'), codigo('OS_SEM_APARELHO'));
  assert.throws(() => lerNovaOs({ ...base, defeitos: [] }, DEF, '2026-11-28'), codigo('OS_SEM_DEFEITO'));
  assert.doesNotThrow(() => lerNovaOs({ ...base, defeitos: [], relato: 'Não carrega às vezes' }, DEF, '2026-11-28'));
  assert.throws(() => lerNovaOs({ ...base, senhaTipo: 'senha', senhaValor: '' }, DEF, '2026-11-28'), codigo('SENHA_VAZIA'));
  assert.throws(() => lerNovaOs({ ...base, tipo: 'garantia' }, DEF, '2026-11-28'), codigo('OS_SEM_ORIGEM'));
  assert.equal(lerNovaOs({ ...base, tipo: 'garantia', osOrigemNumero: 12 }, DEF, '2026-11-28').osOrigemNumero, 12);
  assert.throws(() => lerNovaOs({ ...base, previsao: '2026-11-27' }, DEF, '2026-11-28'), codigo('PREVISAO_PASSADA'));
  assert.throws(() => lerNovaOs({ ...base, imei: '356938035643808' }, DEF, '2026-11-28'), ErroDominio);
});

test('nova OS: pílulas de risco com texto livre e orçamento do passo 3', () => {
  const P = '22222222-2222-4222-8222-222222222222';
  const os = lerNovaOs({ ...base, riscos: ['Pode perder True Tone'], risco: 'Tela já trocada antes',
    orcamento: [{ tipo: 'servico', servicoId: null, descricao: ' Troca  de tela ', quantidade: '', preco: '250' }, { tipo: 'peca', produtoId: P, quantidade: '2', preco: '20,50' }] }, DEF, '2026-11-28');
  assert.equal(os.risco, 'Pode perder True Tone. Tela já trocada antes.');
  assert.deepEqual(os.orcamento, [
    { tipo: 'servico', servicoId: null, descricao: 'Troca de tela', item: { tipo: 'servico', quantidade: 1, precoUnitario: 25000 } },
    { tipo: 'peca', produtoId: P, item: { tipo: 'peca', quantidade: 2, precoUnitario: 2050 } },
  ]);
  assert.deepEqual(lerNovaOs(base, DEF, '2026-11-28').orcamento, []);
  assert.equal(lerNovaOs(base, DEF, '2026-11-28').risco, null);
  assert.throws(() => lerNovaOs({ ...base, orcamento: [{ tipo: 'peca', produtoId: 'x', preco: '1' }] }, DEF, '2026-11-28'), codigo('PRODUTO_NAO_ENCONTRADO'));
  assert.throws(() => lerNovaOs({ ...base, orcamento: [{ tipo: 'servico', preco: '' }] }, DEF, '2026-11-28'), codigo('PRECO_OBRIGATORIO'));
  assert.throws(() => lerNovaOs({ ...base, orcamento: Array.from({ length: 21 }, () => ({ tipo: 'servico', preco: '1' })) }, DEF, '2026-11-28'), codigo('ORCAMENTO_GRANDE'));
});
