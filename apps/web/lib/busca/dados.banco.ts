// Integração: busca geral como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hojeNoFuso, lerChecklistOs, TODAS_PERMISSOES } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { abrirOs } from '../os/dados.ts';
import { criarClienteRapido, finalizarVenda } from '../vendas/dados.ts';
import type { Carrinho } from '../vendas/regras.ts';
import { buscarGeral } from './dados.ts';
import { lerTermo } from './regras.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco & { lojaId: string };

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
async function buscar(texto: string, permissoes: readonly string[] = TODAS_PERMISSOES, onde: ContextoBanco = ctx) {
  const g = await acesso.comEmpresa(onde, (tx) => buscarGeral(tx, lerTermo(texto)!, permissoes));
  return Object.fromEntries(g.map((x) => [x.titulo, x.itens.map((i) => i.titulo)]));
}

before(async () => {
  ctx = await empresa('Busca (teste web)');
  outra = await empresa('Busca outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: ctx.lojaId, tipo: 'ajuste', data: hojeNoFuso(), custos_extras: 0, total: 420000, status_inicial: 'disponivel',
      itens: [
        { modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', condicao: 'seminovo', bateria: 95, custo: 220000, custo_extra: 0, preco: 300000 },
        { modelo_id: 'iphone-13-128-estelar', imei1: '352008560000389', condicao: 'seminovo', custo: 200000, custo_extra: 0, preco: 290000 },
      ],
    } as never)}) as r`;
    const [i] = await tx<{ id: string }[]>`select id from item_serializado where entrada_id = ${r!.r.entrada_id} and imei1 = '356938035643809'`;
    const cliente = await criarClienteRapido(tx, { nome: 'Eduarda Nunes', whatsapp: '(21) 98765-0105', origem: '' }, q());
    await abrirCaixa(tx, 0, q());
    await finalizarVenda(tx, {
      linhas: [{ tipo: 'aparelho', id: i!.id, quantidade: 1, preco: 300000 }], desconto: null, pagamentos: [{ forma: 'pix', valor: 300000 }],
      trocas: [], clienteId: cliente.id, cpfCliente: null, observacao: '',
    } as Carrinho, { editarPreco: true, descontoAcimaDoLimite: false });
    await abrirOs(tx, {
      tipo: 'nova', osOrigemNumero: null, clienteId: cliente.id, itemId: null, modeloId: null, aparelho: 'iPhone 13', imei: null, serial: null,
      defeitos: ['Bateria'], relato: null, checklist: lerChecklistOs({ liga: 'ok' }), senha: { tipo: 'nenhuma', valor: null },
      acessorios: null, risco: null, previsao: null, tecnicoId: null, orcamento: [],
    }, null, q());
  });
});
after(async () => { await sql.end(); });

test('modelo acha aparelhos (em estoque primeiro), quem comprou, venda e OS', async () => {
  assert.deepEqual(await buscar('iphone 13'), {
    Aparelhos: ['iPhone 13 128 GB Estelar · Seminovo', 'iPhone 13 128 GB Estelar · Seminovo'],
    Clientes: ['Eduarda Nunes'], 'Vendas e OS': ['Venda #1', 'OS #1'],
  });
  const g = await acesso.comEmpresa(ctx, (tx) => buscarGeral(tx, lerTermo('iphone 13 128gb')!, TODAS_PERMISSOES));
  assert.deepEqual(g[0]!.itens.map((i) => i.imei), ['352008560000389', '356938035643809']);
});

test('IMEI bipado (inteiro, com espaços ou o final) vem primeiro e acha a venda', async () => {
  const g = await acesso.comEmpresa(ctx, (tx) => buscarGeral(tx, lerTermo('35 693803 564380 9')!, TODAS_PERMISSOES));
  assert.equal(g[0]!.itens[0]!.imei, '356938035643809');
  assert.match(g[0]!.itens[0]!.detalhe, /^Vendido · bateria 95%$/);
  assert.deepEqual(await buscar('643809'), { Aparelhos: ['iPhone 13 128 GB Estelar · Seminovo'], Clientes: ['Eduarda Nunes'], 'Vendas e OS': ['Venda #1'] });
});

test('número, telefone e nome', async () => {
  assert.deepEqual(await buscar('venda 1'), { 'Vendas e OS': ['Venda #1'] });
  assert.deepEqual(await buscar('os #1'), { 'Vendas e OS': ['OS #1'] });
  assert.deepEqual((await buscar('(21) 98765-0105')).Clientes, ['Eduarda Nunes']);
  assert.deepEqual(await buscar('eduarda'), { Clientes: ['Eduarda Nunes'], 'Vendas e OS': ['Venda #1', 'OS #1'] });
  assert.deepEqual(await buscar('100%'), {});
});

test('só mostra o que a pessoa pode ver, e nunca o de outra loja', async () => {
  assert.deepEqual(await buscar('iphone 13', ['os.ver']), { 'Vendas e OS': ['OS #1'] });
  assert.deepEqual(Object.keys(await buscar('iphone 13', ['estoque.ver'])), ['Aparelhos']);
  // sem ver vendas, o cliente não é achado pelo que comprou nem mostra a compra
  assert.deepEqual(await buscar('iphone 13', ['clientes.ver']), {});
  const g = await acesso.comEmpresa(ctx, (tx) => buscarGeral(tx, lerTermo('eduarda')!, ['clientes.ver']));
  assert.deepEqual(g.map((x) => x.itens.map((i) => i.detalhe)), [['(21) 98765-0105']]);
  assert.deepEqual(await buscar('iphone 13', ['inicio.ver']), {});
  for (const t of ['iphone 13', '356938035643809', 'eduarda', '1']) assert.deepEqual(await buscar(t, TODAS_PERMISSOES, outra), {});
});
