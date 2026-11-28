import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroDominio } from '@gestorcell/core';
import { garantiaDoItem, lerCarrinho, montarVenda, type ConfigVenda, type ItemDoBanco } from './regras.ts';

const A = '11111111-1111-4111-8111-111111111111';
const P = '22222222-2222-4222-8222-222222222222';
const M = '33333333-3333-4333-8333-333333333333';
const ITENS: ItemDoBanco[] = [
  { tipo: 'aparelho', id: A, descricao: 'iPhone 13', precoTabela: 300000, custo: 220000, condicao: 'seminovo' },
  { tipo: 'produto', id: P, descricao: 'Capinha', precoTabela: 5000, custo: 1000, condicao: null },
];
const MAQ = [{ id: M, debitoBps: 199, creditoBps: [349, 499, 549] }];
const CONFIG: ConfigVenda = { descontoMaximoBps: 1000, garantiaDias: { lacrado: 365, seminovo: 90, usado: 90, produto: 0 } };
const IDS = { lojaId: 'loja', caixaId: 'caixa' };
const todos = { editarPreco: true, descontoAcimaDoLimite: false };
const codigo = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;

test('carrinho do navegador: ids e números conferidos, lixo recusado', () => {
  const c = lerCarrinho({ linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }], pagamentos: [{ forma: 'pix', valor: 1 }], desconto: { tipo: 'percentual', bps: 500 }, clienteId: 'x' });
  assert.equal(c.linhas[0]!.id, A);
  assert.deepEqual(c.desconto, { tipo: 'percentual', bps: 500 });
  assert.equal(c.clienteId, null);
  assert.throws(() => lerCarrinho({ linhas: [{ tipo: 'aparelho', id: '../x' }] }), codigo('ITEM_INVALIDO'));
  assert.throws(() => lerCarrinho({ linhas: [], pagamentos: [{ forma: 'cheque', valor: 1 }] }), codigo('PAGAMENTO_INVALIDO'));
});

test('monta a venda: garantia pela condição, taxa da maquininha, desconto rateado', () => {
  const { calculada, corpo } = montarVenda({
    linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }, { tipo: 'produto', id: P, quantidade: 2, preco: 5000 }],
    desconto: { tipo: 'valor', valor: 10000 },
    pagamentos: [{ forma: 'pix', valor: 100000 }, { forma: 'credito', valor: 200000, maquininhaId: M, parcelas: 3 }],
    clienteId: null, observacao: '',
  }, ITENS, MAQ, CONFIG, todos, '2026-11-28', IDS);
  assert.equal(calculada.total, 300000);
  const itens = corpo.itens as Record<string, unknown>[];
  assert.equal(itens[0]!.item_id, A);
  assert.equal(itens[0]!.garantia_fim, '2027-02-25');
  assert.equal(itens[1]!.produto_id, P);
  assert.equal(itens[1]!.garantia_fim, undefined);
  const pags = corpo.pagamentos as Record<string, unknown>[];
  assert.deepEqual(pags[1], { forma: 'credito', valor: 200000, parcelas: 3, maquininha_id: M, taxa_bps: 549, taxa: 10980 });
});

test('sem permissão: preço igual ao da tabela e aparelho sem preço não vende; desconto acima do limite recusado', () => {
  const base = { desconto: null, pagamentos: [{ forma: 'pix' as const, valor: 300000 }], clienteId: null, observacao: '' };
  assert.throws(() => montarVenda({ ...base, linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 290000 }], pagamentos: [{ forma: 'pix', valor: 290000 }] },
    ITENS, MAQ, CONFIG, { editarPreco: false, descontoAcimaDoLimite: false }, '2026-11-28', IDS), codigo('PRECO_SEM_PERMISSAO'));
  assert.throws(() => montarVenda({ ...base, linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }] },
    [{ ...ITENS[0]!, precoTabela: null }], MAQ, CONFIG, { editarPreco: false, descontoAcimaDoLimite: false }, '2026-11-28', IDS), codigo('SEM_PRECO'));
  assert.throws(() => montarVenda({ ...base, linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }], desconto: { tipo: 'percentual', bps: 1500 }, pagamentos: [{ forma: 'pix', valor: 255000 }] },
    ITENS, MAQ, CONFIG, todos, '2026-11-28', IDS), codigo('DESCONTO_ACIMA_DO_LIMITE'));
  assert.throws(() => montarVenda({ ...base, linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }], pagamentos: [{ forma: 'pix', valor: 100 }] },
    ITENS, MAQ, CONFIG, todos, '2026-11-28', IDS), codigo('PAGAMENTO_INCOMPLETO'));
  assert.throws(() => montarVenda({ ...base, linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }], pagamentos: [{ forma: 'credito', valor: 300000, maquininhaId: M, parcelas: 9 }] },
    ITENS, MAQ, CONFIG, todos, '2026-11-28', IDS), codigo('PARCELAS_SEM_TAXA'));
});

test('garantia: lacrado um ano, zero dias não dá garantia', () => {
  assert.equal(garantiaDoItem({ ...ITENS[0]!, condicao: 'lacrado' }, CONFIG, '2026-11-28'), '2027-11-27');
  assert.equal(garantiaDoItem(ITENS[1]!, CONFIG, '2026-11-28'), null);
});
