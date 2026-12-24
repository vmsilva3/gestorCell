// Integração: lista de Vendas com busca, período, filtros e soma, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hojeNoFuso, type DataISO } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarProduto } from '../produtos/dados.ts';
import { consultarVendas } from './consulta.ts';
import { cancelarVenda, criarClienteRapido, devolverItens, finalizarVenda } from './dados.ts';
import { lerFiltrosVendas, POR_LOTE } from './filtros.ts';
import type { Carrinho } from './regras.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let bia: ContextoBanco;
let outra: ContextoBanco & { lojaId: string };
let produto: string;
let checklist: Record<string, boolean>;

const hoje = hojeNoFuso();
const dia = (n: number): DataISO => new Date(Date.parse(`${hoje}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const VENDIDO = '356938035643809';
const DA_TROCA = '356938035643817';
const permissoes = { editarPreco: true, descontoAcimaDoLimite: false };

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Ana', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}
const vender = (quem: ContextoBanco, c: Partial<Carrinho>) => acesso.comEmpresa(quem, (tx) => finalizarVenda(tx,
  { linhas: [], desconto: null, pagamentos: [], trocas: [], clienteId: null, cpfCliente: null, observacao: '', ...c } as Carrinho, permissoes));
const consultar = (query = '', { quem = ctx as ContextoBanco, verTotal = true, em = hoje } = {}) =>
  acesso.comEmpresa(quem, (tx) => consultarVendas(tx, lerFiltrosVendas(Object.fromEntries(new URLSearchParams(query)), em), verTotal));
const numeros = async (query: string) => (await consultar(query)).vendas.map((v) => v.numero);

// Vendas 1 (Ana, Maria, aparelho R$ 3.000), 2 (Ana, João, troca), 3 (Bia, 2 capinhas, uma devolvida) e 4 (Bia, cancelada)
before(async () => {
  ctx = await empresa('Lista de vendas (teste web)');
  outra = await empresa('Lista de vendas outra (teste web)');
  const q = { empresaId: ctx.empresaId, usuarioId: ctx.usuarioId };
  checklist = { conta: true, liga: true, tela: true, biometria: true, cameras: true, audio: true, botoes: true, sinal: true };
  const { aparelho, maria, joao, biaId } = await acesso.comEmpresa(ctx, async (tx) => {
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: ctx.lojaId, tipo: 'ajuste', data: hoje, custos_extras: 0, total: 220000, status_inicial: 'disponivel',
      itens: [{ modelo_id: 'iphone-13-128-estelar', imei1: VENDIDO, condicao: 'seminovo', custo: 220000, custo_extra: 0, preco: 300000 }],
    } as never)}) as r`;
    const [i] = await tx<{ id: string }[]>`select id from item_serializado where entrada_id = ${r!.r.entrada_id}`;
    produto = await criarProduto(tx, { nome: 'Capinha', categoria: 'acessorio', codigoBarras: null, preco: 5000, estoqueMinimo: 0 }, { quantidade: 200, custo: 1000 }, q);
    const [u] = await tx<{ id: string }[]>`
      insert into usuario (empresa_id, perfil_id, nome, email)
      select ${ctx.empresaId}, id, 'Bia', 'bia@exemplo.com.br' from perfil where nome = 'Vendedor' returning id`;
    await abrirCaixa(tx, 10000, q);
    return {
      aparelho: i!.id, biaId: u!.id,
      maria: (await criarClienteRapido(tx, { nome: 'Maria Souza', whatsapp: '(11) 98765-4321', origem: '' }, q)).id,
      joao: (await criarClienteRapido(tx, { nome: 'João 100% Teste', whatsapp: '(11) 91234-5678', origem: '' }, q)).id,
    };
  });
  bia = { empresaId: ctx.empresaId, usuarioId: biaId };
  await vender(ctx, { linhas: [{ tipo: 'aparelho', id: aparelho, quantidade: 1, preco: 300000 }], pagamentos: [{ forma: 'pix', valor: 300000 }], clienteId: maria });
  await vender(ctx, {
    linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 2000 }], clienteId: joao, cpfCliente: '52998224725',
    trocas: [{ modeloId: 'iphone-13-128-estelar', imei: DA_TROCA, serial: null, condicao: 'usado', bateria: 80, valor: 3000, checklist, observacao: '' }],
  });
  const tres = await vender(bia, { linhas: [{ tipo: 'produto', id: produto, quantidade: 2, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 10000 }] });
  const quatro = await vender(bia, { linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 5000 }], clienteId: maria });
  await acesso.comEmpresa(ctx, async (tx) => {
    const [item] = await tx<{ id: number }[]>`select id from venda_item where venda_id = ${tres.vendaId}`;
    await devolverItens(tx, { vendaId: tres.vendaId, motivo: 'Desistiu de uma', forma: 'pix', destino: 'disponivel', itens: [{ vendaItemId: Number(item!.id), quantidade: 1 }] });
    await cancelarVenda(tx, quatro.vendaId, 'Cliente desistiu');
  });
});
after(async () => { await sql.end(); });

test('hoje: mais nova primeiro; cancelada aparece mas não soma; devolução sai do total', async () => {
  const r = await consultar();
  assert.deepEqual(r.vendas.map((v) => [v.numero, v.total, v.devolvido, v.status, v.cliente, v.vendedor]), [
    [4, 5000, 0, 'cancelada', 'Maria Souza', 'Bia'],
    [3, 10000, 5000, 'concluida', null, 'Bia'],
    [2, 5000, 0, 'concluida', 'João 100% Teste', 'Ana'],
    [1, 300000, 0, 'concluida', 'Maria Souza', 'Ana'],
  ]);
  assert.deepEqual(r.resumo, { concluidas: 3, canceladas: 1, total: 310000, devolvido: 5000 });
  assert.equal(r.temMais, false);
  assert.match(r.vendas[0]!.quando, /^\d{2}:\d{2}$/);
  assert.match((await consultar('periodo=7d')).vendas[0]!.quando, /^\d{2}\/\d{2} \d{2}:\d{2}$/);
  assert.deepEqual(r.vendedores.map((v) => v.nome), ['Ana', 'Bia']);
});

test('quem não vê o faturamento recebe a quantidade, nunca a soma', async () => {
  for (const query of ['', 'busca=Maria', `vendedor=${bia.usuarioId}`]) {
    const { resumo } = await consultar(query, { quem: bia, verTotal: false });
    assert.equal(resumo.total, null);
    assert.equal(resumo.devolvido, null);
    assert.ok(resumo.concluidas > 0);
  }
});

test('busca por número, IMEI vendido, IMEI da troca e cliente', async () => {
  assert.deepEqual(await numeros('busca=VD 000003'), [3]);
  assert.deepEqual(await numeros('busca=2'), [2]);
  assert.deepEqual(await numeros(`busca=${VENDIDO}`), [1]);
  assert.deepEqual(await numeros('busca=35 693803 564380 9'), [1]);
  assert.deepEqual(await numeros('busca=43809'), [1]);
  assert.deepEqual(await numeros(`busca=${DA_TROCA}`), [2]);
  assert.deepEqual(await numeros('busca=maria'), [4, 1]);
  // o % digitado é texto, não curinga
  assert.deepEqual(await numeros('busca=100%25'), [2]);
  assert.deepEqual(await numeros('busca=%25'), [2]);
  assert.deepEqual(await numeros("busca=' or 1=1 --"), []);
});

test('vendedor e situação filtram a lista e a soma juntos', async () => {
  const daBia = await consultar(`vendedor=${bia.usuarioId}`);
  assert.deepEqual(daBia.vendas.map((v) => v.numero), [4, 3]);
  assert.deepEqual(daBia.resumo, { concluidas: 1, canceladas: 1, total: 5000, devolvido: 5000 });
  assert.deepEqual((await consultar(`vendedor=${bia.usuarioId}&situacao=concluida&busca=Maria`)).vendas, []);
  const canceladas = await consultar('situacao=cancelada');
  assert.deepEqual([canceladas.vendas.map((v) => v.numero), canceladas.resumo.total], [[4], 0]);
  // vendedor que não é da loja sai do filtro, na lista e na tela
  const estranho = await consultar(`vendedor=${outra.usuarioId}`);
  assert.equal(estranho.filtros.vendedor, null);
  assert.equal(estranho.vendas.length, 4);
});

test('período conta o dia de São Paulo, com as duas pontas dentro', async () => {
  const qtd = async (query: string, em: DataISO) => (await consultar(query, { em })).vendas.length;
  assert.equal(await qtd('', dia(1)), 0);
  assert.equal(await qtd('periodo=7d', dia(6)), 4);
  assert.equal(await qtd('periodo=7d', dia(7)), 0);
  assert.equal(await qtd('periodo=30d', dia(29)), 4);
  assert.equal(await qtd('periodo=30d', dia(30)), 0);
  assert.equal(await qtd(`periodo=datas&de=${hoje}&ate=${hoje}`, hoje), 4);
  assert.equal(await qtd(`periodo=datas&de=${dia(-9)}&ate=${dia(-1)}`, hoje), 0);
  // a busca sem período acha a venda antiga
  assert.equal(await qtd('busca=Maria', dia(400)), 2);
});

test('outra loja não vê nada, nem buscando o IMEI', async () => {
  for (const query of ['', `busca=${VENDIDO}`, 'periodo=todas', `vendedor=${bia.usuarioId}`]) {
    const r = await consultar(query, { quem: outra });
    assert.deepEqual([r.vendas, r.vendedores, r.resumo.total, r.lojaJaVendeu], [[], [], 0, false]);
  }
});

test('ver mais: a lista vem em lotes, mas a soma é do filtro inteiro', async () => {
  for (let i = 0; i < POR_LOTE; i += 1) await vender(ctx, { linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 5000 }] });
  const um = await consultar();
  assert.deepEqual([um.vendas.length, um.temMais, um.resumo.concluidas, um.resumo.total], [POR_LOTE, true, POR_LOTE + 3, 310000 + POR_LOTE * 5000]);
  const dois = await consultar('mostrar=2');
  assert.deepEqual([dois.vendas.length, dois.temMais, dois.resumo.total], [POR_LOTE + 4, false, um.resumo.total]);
  assert.equal(new Set(dois.vendas.map((v) => v.id)).size, POR_LOTE + 4);
});
