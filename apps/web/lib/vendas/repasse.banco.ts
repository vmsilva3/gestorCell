// Integração: taxa do crédito repassada ao cliente, gravada como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarMaquininha } from '../maquininhas/dados.ts';
import { criarProduto } from '../produtos/dados.ts';
import { finalizarVenda, lerVenda } from './dados.ts';
import type { Carrinho, PagamentoCarrinho } from './regras.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let produto: string;
let maq: string;
// quem não pode mudar preço também repassa (decisão do dono, 24/12/2026)
const vendedor = { editarPreco: false, descontoAcimaDoLimite: false, verLucro: false, lancarContas: false };
const carrinho = (pagamentos: PagamentoCarrinho[], preco = 300000): Carrinho => ({
  linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco }], desconto: null, pagamentos, trocas: [], clienteId: null, cpfCliente: null, observacao: '',
});
const vender = (c: Carrinho) => acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, c, vendedor));

before(async () => {
  const c = await acesso.criarEmpresa({ empresa: 'Repasse (teste web)', loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  ctx = { empresaId: c.empresaId, usuarioId: c.usuarioId };
  await acesso.comEmpresa(ctx, async (tx) => {
    const q = { empresaId: c.empresaId, usuarioId: c.usuarioId };
    produto = await criarProduto(tx, { nome: 'Caixa de som', categoria: 'acessorio', codigoBarras: null, preco: 300000, estoqueMinimo: 0 }, { quantidade: 5, custo: 220000 }, q);
    maq = await criarMaquininha(tx, { nome: 'Azul', debitoBps: 199, creditoBps: [349, 499, 549], prazoDebitoDias: 1, prazoCreditoDias: 30 }, q);
    await abrirCaixa(tx, 0, q);
  });
});
after(async () => { await sql.end(); });

test('taxa repassada: o banco grava o total com a taxa no preço do item e a loja recebe o preço cheio', async () => {
  const v = await vender(carrinho([{ forma: 'credito', valor: 300000, maquininhaId: maq, parcelas: 3, repassarTaxa: true, cobrado: 317427 }]));
  const lida = await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, v.vendaId, true));
  assert.equal(lida!.total, 317427);
  const [g] = await acesso.comEmpresa(ctx, (tx) => tx<{ taxas: number; custo: number; preco: number; receber: number }[]>`
    select v.taxas::int as taxas, v.custo::int as custo, i.preco_unitario::int as preco,
           (select sum(l.valor)::int from lancamento l where l.origem_id = v.id and l.tipo = 'receber') as receber
      from venda v join venda_item i on i.empresa_id = v.empresa_id and i.venda_id = v.id where v.id = ${v.vendaId}`);
  // lucro = 317.427 − 17.427 − 220.000 = 80.000, o mesmo de um Pix de 300.000
  assert.deepEqual({ ...g }, { taxas: 17427, custo: 220000, preco: 317427, receber: 300000 });
});

test('dividido: só a parte marcada no crédito paga a taxa', async () => {
  const v = await vender(carrinho([{ forma: 'pix', valor: 200000 }, { forma: 'credito', valor: 100000, maquininhaId: maq, parcelas: 1, repassarTaxa: true, cobrado: 103616 }]));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, v.vendaId, true)))!.total, 303616);
});

test('a tela cobrou outra taxa: nada é gravado; repassar não libera mudar o preço', async () => {
  const contar = async () => (await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from venda`))[0]!.n;
  const antes = await contar();
  const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
  await assert.rejects(vender(carrinho([{ forma: 'credito', valor: 300000, maquininhaId: maq, parcelas: 3, repassarTaxa: true, cobrado: 310000 }])), erro('TAXA_MUDOU'));
  await assert.rejects(vender(carrinho([{ forma: 'credito', valor: 290000, maquininhaId: maq, parcelas: 3, repassarTaxa: true, cobrado: 306846 }], 290000)), erro('PRECO_SEM_PERMISSAO'));
  assert.equal(await contar(), antes);
});
