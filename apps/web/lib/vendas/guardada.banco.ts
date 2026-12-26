// Integração: venda guardada sem internet e enviada depois, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarMaquininha, editarMaquininha } from '../maquininhas/dados.ts';
import { criarProduto } from '../produtos/dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { enviarVendaGuardada, vendidaSemInternet } from './guardada.ts';
import type { Carrinho } from './regras.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let produto: string;
let caixa: string;

const pode = { editarPreco: false, descontoAcimaDoLimite: false };
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
const carrinho = (quantidade: number): Carrinho => ({
  linhas: [{ tipo: 'produto', id: produto, quantidade, preco: 5000 }], desconto: null,
  pagamentos: [{ forma: 'dinheiro', valor: 5000 * quantidade }], trocas: [], clienteId: null, cpfCliente: null, observacao: '',
});

before(async () => {
  const c = await acesso.criarEmpresa({ empresa: 'Venda guardada (teste web)', loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  ctx = { empresaId: c.empresaId, usuarioId: c.usuarioId };
  await acesso.comEmpresa(ctx, async (tx) => {
    produto = await criarProduto(tx, { nome: 'Carregador USB-C', categoria: 'acessorio', codigoBarras: '7890000000017', preco: 5000, estoqueMinimo: 0 },
      { quantidade: 10, custo: 1500 }, ctx);
    caixa = await abrirCaixa(tx, 0, ctx);
  });
});
after(async () => { await sql.end(); });

test('a mesma chave grava uma vez só: o segundo envio devolve a mesma venda', async () => {
  const chave = randomUUID();
  const vendidaEm = new Date(Date.now() - 2 * 3_600_000);
  const enviar = () => acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, carrinho(2), pode, { chave, vendidaEm, caixaId: caixa }));
  const [a, b] = await Promise.all([enviar(), enviar()]);
  assert.notEqual(a.repetida, b.repetida);
  assert.equal(b.vendaId, a.vendaId);
  const [conta] = await acesso.comEmpresa(ctx, (tx) => tx<{ vendas: number; saldo: number }[]>`
    select (select count(*)::int from venda) as vendas,
           (select sum(quantidade)::int from produto_saldo where produto_id = ${produto}) as saldo`);
  assert.deepEqual(conta, { vendas: 1, saldo: 8 });
  // o detalhe da venda mostra a hora em que ela foi feita sem internet
  assert.match(await acesso.comEmpresa(ctx, (tx) => vendidaSemInternet(tx, a.vendaId)) ?? '', /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
});

test('venda finalizada com internet leva chave, mas não aparece como feita sem internet', async () => {
  const r = await acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, carrinho(1), pode, { chave: randomUUID(), vendidaEm: null, caixaId: null }));
  assert.equal(await acesso.comEmpresa(ctx, (tx) => vendidaSemInternet(tx, r.vendaId)), null);
});

test('caixa da venda fechado, prazo vencido ou relógio adiantado: nada é gravado', async () => {
  const antes = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from venda`);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, carrinho(1), pode, { chave: randomUUID(), vendidaEm: new Date(), caixaId: null })), erro('VENDA_GUARDADA_CAIXA'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, carrinho(1), pode, { chave: randomUUID(), vendidaEm: new Date(), caixaId: randomUUID() })), erro('CAIXA_DA_VENDA_FECHADO'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, carrinho(1), pode, { chave: randomUUID(), vendidaEm: new Date(Date.now() - 73 * 3_600_000), caixaId: caixa })), erro('VENDA_GUARDADA_VENCIDA'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, carrinho(1), pode, { chave: randomUUID(), vendidaEm: new Date(Date.now() + 3_600_000), caixaId: caixa })), erro('VENDA_GUARDADA_DATA'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, carrinho(1), pode, { chave: 'nao-e-chave', vendidaEm: null, caixaId: null })), erro('VENDA_GUARDADA_CHAVE'));
  // preço diferente sem permissão de editar: fica pendente, como na venda com internet
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, { ...carrinho(1), linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 4000 }], pagamentos: [{ forma: 'dinheiro', valor: 4000 }] }, pode, { chave: randomUUID(), vendidaEm: new Date(), caixaId: caixa })), erro('PRECO_SEM_PERMISSAO'));
  const depois = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from venda`);
  assert.deepEqual(depois, antes);
});

test('taxa repassada na venda guardada: entra pelo valor cobrado; se a taxa mudou, não grava nada', async () => {
  const taxas = { nome: 'Azul', debitoBps: 199, creditoBps: [349, 499, 549], prazoDebitoDias: 1, prazoCreditoDias: 30 };
  const maq = await acesso.comEmpresa(ctx, (tx) => criarMaquininha(tx, taxas, ctx));
  // 50,00 à vista a 3,49%: o cliente paga 51,81
  const comTaxa: Carrinho = { ...carrinho(1), pagamentos: [{ forma: 'credito', valor: 5000, maquininhaId: maq, parcelas: 1, repassarTaxa: true, cobrado: 5181 }] };
  const enviar = (chave: string) => acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, comTaxa, pode, { chave, vendidaEm: new Date(Date.now() - 3_600_000), caixaId: caixa }));
  const chave = randomUUID();
  const a = await enviar(chave);
  const [v] = await acesso.comEmpresa(ctx, (tx) => tx<{ total: number; taxas: number }[]>`select total::int as total, taxas::int as taxas from venda where id = ${a.vendaId}`);
  assert.deepEqual({ ...v }, { total: 5181, taxas: 181 });

  await acesso.comEmpresa(ctx, (tx) => editarMaquininha(tx, maq, { ...taxas, creditoBps: [400, 499, 549] }, ctx));
  // a que já entrou não é conferida de novo; uma nova, com a taxa antiga, é recusada
  const b = await enviar(chave);
  assert.equal(b.vendaId, a.vendaId);
  assert.equal(b.repetida, true);
  const contar = async () => (await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from venda`))[0]!.n;
  const antes = await contar();
  await assert.rejects(enviar(randomUUID()), erro('TAXA_MUDOU'));
  assert.equal(await contar(), antes);
});
