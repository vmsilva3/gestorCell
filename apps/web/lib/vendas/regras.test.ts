import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checklistPadrao, ErroDominio } from '@gestorcell/core';
import { garantiaDoItem, lerCarrinho, montarVenda, type ConfigVenda, type ItemDoBanco } from './regras.ts';

const CHECKLIST = checklistPadrao('troca');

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
  const c = lerCarrinho({ linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }], pagamentos: [{ forma: 'pix', valor: 1 }], desconto: { tipo: 'percentual', bps: 500 }, clienteId: 'x' }, CHECKLIST);
  assert.equal(c.linhas[0]!.id, A);
  assert.deepEqual(c.desconto, { tipo: 'percentual', bps: 500 });
  assert.equal(c.clienteId, null);
  assert.throws(() => lerCarrinho({ linhas: [{ tipo: 'aparelho', id: '../x' }] }, CHECKLIST), codigo('ITEM_INVALIDO'));
  assert.throws(() => lerCarrinho({ linhas: [], pagamentos: [{ forma: 'cheque', valor: 1 }] }, CHECKLIST), codigo('PAGAMENTO_INVALIDO'));
});

test('monta a venda: garantia pela condição, taxa da maquininha, desconto rateado', () => {
  const { calculada, corpo } = montarVenda({
    linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }, { tipo: 'produto', id: P, quantidade: 2, preco: 5000 }],
    desconto: { tipo: 'valor', valor: 10000 },
    pagamentos: [{ forma: 'pix', valor: 100000 }, { forma: 'credito', valor: 200000, maquininhaId: M, parcelas: 3 }],
    trocas: [], clienteId: null, cpfCliente: null, observacao: '',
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
  const base = { desconto: null, pagamentos: [{ forma: 'pix' as const, valor: 300000 }], trocas: [], clienteId: null, cpfCliente: null, observacao: '' };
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

const OK = { conta: true, liga: true, tela: false, biometria: true, cameras: true, audio: true, botoes: true, sinal: true };

test('troca: lida da tela com IMEI válido e checklist; vira pagamento e vai no corpo', async () => {
  const { lerTroca } = await import('./regras.ts');
  const t = lerTroca({ modeloId: 'iphone-11-64-preto', imei: '35 693803 564380 9', condicao: 'usado', bateria: 81, valor: 150000, checklist: OK }, CHECKLIST);
  assert.equal(t.imei, '356938035643809');
  assert.equal(t.checklist.tela, false);
  assert.throws(() => lerTroca({ modeloId: 'iphone-11-64-preto', imei: '356938035643808', valor: 1, checklist: OK }, CHECKLIST), (e: unknown) => e instanceof ErroDominio);
  assert.throws(() => lerTroca({ modeloId: 'iphone-11-64-preto', imei: '356938035643809', valor: 1, checklist: { ...OK, conta: false } }, CHECKLIST), codigo('TROCA_BLOQUEADA'));
  assert.throws(() => lerTroca({ modeloId: '', imei: '356938035643809', valor: 1, checklist: OK }, CHECKLIST), codigo('TROCA_SEM_MODELO'));
  assert.throws(() => lerTroca({ modeloId: 'x', valor: 1, checklist: OK }, CHECKLIST), codigo('TROCA_SEM_IDENTIFICACAO'));

  const base = { linhas: [{ tipo: 'aparelho' as const, id: A, quantidade: 1, preco: 300000 }], desconto: null, pagamentos: [{ forma: 'pix' as const, valor: 150000 }], trocas: [t], cpfCliente: null, observacao: '' };
  assert.throws(() => montarVenda({ ...base, clienteId: null }, ITENS, MAQ, CONFIG, todos, '2026-11-28', IDS), codigo('TROCA_SEM_CLIENTE'));
  const { calculada, corpo } = montarVenda({ ...base, clienteId: P }, ITENS, MAQ, CONFIG, todos, '2026-11-28', IDS);
  assert.equal(calculada.pago, 300000);
  assert.deepEqual((corpo.pagamentos as unknown[]).length, 1);
  assert.deepEqual(corpo.trocas, [{ modelo_id: 'iphone-11-64-preto', imei1: '356938035643809', condicao: 'usado', bateria: 81, valor: 150000, checklist: t.checklist }]);
});

test('carrinho: CPF do cliente conferido', () => {
  assert.equal(lerCarrinho({ cpfCliente: '529.982.247-25' }, CHECKLIST).cpfCliente, '52998224725');
  assert.throws(() => lerCarrinho({ cpfCliente: '123' }, CHECKLIST), codigo('CPF_INVALIDO'));
});

test('taxa repassada: qualquer vendedor usa, o servidor calcula e confere com o que a tela cobrou', () => {
  const vendedor = { editarPreco: false, descontoAcimaDoLimite: false };
  const carrinho = (cobrado: unknown, desconto: unknown = null, valor = 300000) => lerCarrinho({
    linhas: [{ tipo: 'aparelho', id: A, quantidade: 1, preco: 300000 }], desconto,
    pagamentos: [{ forma: 'credito', valor, maquininhaId: M, parcelas: 3, repassarTaxa: true, cobrado }],
  }, CHECKLIST);
  const montar = (c: ReturnType<typeof lerCarrinho>) => montarVenda(c, ITENS, MAQ, CONFIG, vendedor, '2026-12-24', IDS);
  // 3x a 5,49%: 3 × R$ 1.058,09
  const { calculada, corpo } = montar(carrinho(317427));
  assert.equal(calculada.total, 317427);
  assert.equal((corpo.itens as Record<string, unknown>[])[0]!.preco_unitario, 317427);
  assert.deepEqual((corpo.pagamentos as unknown[])[0], { forma: 'credito', valor: 317427, parcelas: 3, maquininha_id: M, taxa_bps: 549, taxa: 17427 });
  // a taxa mudou depois que a tela abriu (ou a tela não disse quanto cobrou)
  assert.throws(() => montar(carrinho(316000)), codigo('TAXA_MUDOU'));
  assert.throws(() => montar(carrinho(undefined)), codigo('TAXA_MUDOU'));
  // R$ 310 de desconto passa do limite de 10% do preço, mesmo sendo menos de 10% do total com a taxa
  assert.throws(() => montar(carrinho(284628, { tipo: 'valor', valor: 31000 }, 269000)), codigo('DESCONTO_ACIMA_DO_LIMITE'));
  // débito não repassa por aqui
  assert.equal(lerCarrinho({ linhas: [], pagamentos: [{ forma: 'debito', valor: 1, repassarTaxa: true }] }, CHECKLIST).pagamentos[0]!.repassarTaxa, undefined);
});
