// Integração: venda pelo PDV como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { abrirCaixa, caixaAbertoId, lerCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { apagarExemplos, carregarExemplos, contarExemplos } from '../exemplos/dados.ts';
import { criarMaquininha } from '../maquininhas/dados.ts';
import { criarProduto } from '../produtos/dados.ts';
import { buscarClientes, buscarParaVenda, cancelarVenda, criarClienteRapido, finalizarVenda, lerVenda, listarVendas } from './dados.ts';
import { descartarEspera, guardarEspera, lerEstadoPdv, listarEsperas, retomarEspera } from './espera.ts';
import type { Carrinho } from './regras.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco;
let aparelho: string;
let produto: string;
let maq: string;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const todos = { editarPreco: true, descontoAcimaDoLimite: false };
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
const carrinho = (c: Partial<Carrinho>): Carrinho => ({ linhas: [], desconto: null, pagamentos: [], trocas: [], clienteId: null, cpfCliente: null, observacao: '', ...c }) as Carrinho;

before(async () => {
  ctx = await empresa('Vendas (teste web)');
  outra = await empresa('Vendas outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: ctx.lojaId, tipo: 'ajuste', data: '2026-11-20', custos_extras: 0, total: 220000, status_inicial: 'disponivel',
      itens: [{ modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', imei2: '490154203237518', condicao: 'seminovo', custo: 220000, custo_extra: 0, preco: 300000 }],
    } as never)}) as r`;
    const [i] = await tx<{ id: string }[]>`select id from item_serializado where entrada_id = ${r!.r.entrada_id}`;
    aparelho = i!.id;
    produto = await criarProduto(tx, { nome: 'Capinha iPhone 13', categoria: 'acessorio', codigoBarras: '7891234567895', preco: 5000, estoqueMinimo: 0 },
      { quantidade: 5, custo: 1000 }, q());
    maq = await criarMaquininha(tx, { nome: 'Azul', debitoBps: 199, creditoBps: [349, 499, 549], prazoDebitoDias: 1, prazoCreditoDias: 30 }, q());
  });
});
after(async () => { await sql.end(); });

test('sem caixa aberto não vende; busca acha por IMEI, código e nome', async () => {
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 5000 }],
  }), todos)), erro('CAIXA_FECHADO'));
  const porImei = await acesso.comEmpresa(ctx, (tx) => buscarParaVenda(tx, '356938035643809', true));
  assert.equal(porImei[0]!.id, aparelho);
  assert.equal(porImei[0]!.custo, 220000);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => buscarParaVenda(tx, '237518', false)))[0]?.id, aparelho);
  const semCusto = await acesso.comEmpresa(ctx, (tx) => buscarParaVenda(tx, '643809', false));
  assert.equal(semCusto[0]!.custo, null);
  const porCodigo = await acesso.comEmpresa(ctx, (tx) => buscarParaVenda(tx, '7891234567895', true));
  assert.equal(porCodigo[0]!.id, produto);
  assert.equal(porCodigo[0]!.saldo, 5);
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => buscarParaVenda(tx, '356938035643809', true)), []);
});

test('venda com aparelho, acessórios, desconto, cartão e dinheiro com troco', async () => {
  await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 10000, q()));
  const cliente = await acesso.comEmpresa(ctx, (tx) => criarClienteRapido(tx, { nome: 'Maria Souza', whatsapp: '(11) 98765-4321', origem: 'Instagram' }, q()));
  const de_novo = await acesso.comEmpresa(ctx, (tx) => criarClienteRapido(tx, { nome: 'Outra', whatsapp: '11987654321', origem: '' }, q()));
  assert.equal(de_novo.id, cliente.id);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => buscarClientes(tx, '4321')))[0]!.nome, 'Maria Souza');

  const r = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'aparelho', id: aparelho, quantidade: 1, preco: 300000 }, { tipo: 'produto', id: produto, quantidade: 2, preco: 5000 }],
    desconto: { tipo: 'valor', valor: 10000 },
    pagamentos: [{ forma: 'credito', valor: 200000, maquininhaId: maq, parcelas: 3 }, { forma: 'dinheiro', valor: 105000 }],
    clienteId: cliente.id,
  }), todos));
  assert.equal(r.numero, 1);
  const v = await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, r.vendaId, true));
  assert.equal(v!.total, 300000);
  assert.equal(v!.taxas, 10980);
  assert.equal(v!.custo, 222000);
  assert.equal(v!.cliente!.nome, 'Maria Souza');
  assert.deepEqual(v!.pagamentos.map((p) => [p.forma, p.valor, p.parcelas]), [['credito', 200000, 3], ['dinheiro', 100000, 1]]);
  assert.ok(v!.itens[0]!.garantiaFim);

  const estado = await acesso.comEmpresa(ctx, (tx) => tx<{ status: string }[]>`select status from item_serializado where id = ${aparelho}`);
  assert.equal(estado[0]!.status, 'vendido');
  const saldo = await acesso.comEmpresa(ctx, (tx) => tx<{ q: number }[]>`select quantidade as q from produto_saldo where produto_id = ${produto}`);
  assert.equal(saldo[0]!.q, 3);
  const receber = await acesso.comEmpresa(ctx, (tx) => tx<{ valor: number }[]>`select valor from lancamento where tipo = 'receber' and origem_id = ${r.vendaId}`);
  assert.deepEqual(receber.map((x) => Number(x.valor)), [189020]);
  const caixa = await acesso.comEmpresa(ctx, async (tx) => lerCaixa(tx, (await caixaAbertoId(tx))!));
  assert.equal(caixa!.esperado.dinheiro, 110000);
  assert.equal(caixa!.esperado.credito, 200000);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => listarVendas(tx)))[0]!.numero, 1);
  assert.equal(await acesso.comEmpresa(outra, (tx) => lerVenda(tx, r.vendaId, true)), null);

  // o mesmo aparelho não vende duas vezes
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'aparelho', id: aparelho, quantidade: 1, preco: 300000 }], pagamentos: [{ forma: 'pix', valor: 300000 }],
  }), todos)), erro('ITEM_INDISPONIVEL'));
});

test('vender exemplo e depois apagar os exemplos: a venda fica, sem o vínculo', async () => {
  await acesso.comEmpresa(ctx, (tx) => carregarExemplos(tx, q()));
  const ex = await acesso.comEmpresa(ctx, (tx) => tx<{ id: string; preco: number }[]>`select id, preco from item_serializado where exemplo and status = 'disponivel' limit 1`);
  const r = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'aparelho', id: ex[0]!.id, quantidade: 1, preco: Number(ex[0]!.preco) }], pagamentos: [{ forma: 'pix', valor: Number(ex[0]!.preco) }],
  }), todos));
  // a tela de apagar avisa que a venda de teste fica
  assert.equal((await acesso.comEmpresa(ctx, (tx) => contarExemplos(tx))).vendasDeTeste, 1);
  await acesso.comEmpresa(ctx, (tx) => apagarExemplos(tx));
  const v = await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, r.vendaId, false));
  assert.equal(v!.itens[0]!.itemId, null);
  assert.match(v!.itens[0]!.descricao, /iPhone/);
});

test('troca: aparelho do cliente entra em revisão, CPF vai para o cadastro e a venda mostra a troca', async () => {
  const cliente = await acesso.comEmpresa(ctx, (tx) => criarClienteRapido(tx, { nome: 'João Troca', whatsapp: '11912345678', origem: '' }, q()));
  const checklist = { conta: true, liga: true, tela: false, biometria: true, cameras: true, audio: true, botoes: true, sinal: true };
  const r = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }],
    pagamentos: [{ forma: 'pix', valor: 2000 }],
    trocas: [{ modeloId: 'iphone-13-128-estelar', imei: '356938035643817', serial: null, condicao: 'usado', bateria: 80, valor: 3000, checklist, observacao: 'tela riscada' }],
    clienteId: cliente.id, cpfCliente: '52998224725',
  }), todos));
  const v = await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, r.vendaId, true));
  assert.deepEqual(v!.trocas.map((t) => [t.identificacao, t.valor, t.problemas]), [['IMEI 356938035643817', 3000, ['Tela sem trincas, manchas ou toque falhando']]]);
  assert.deepEqual(v!.pagamentos.map((p) => p.forma).sort(), ['pix', 'troca']);
  const item = await acesso.comEmpresa(ctx, (tx) => tx<{ status: string; custo: number; preco: number }[]>`select status, custo, preco from item_serializado where id = ${v!.trocas[0]!.itemId}`);
  // preço sugerido pela margem-alvo de usado (padrão 25%): R$ 30,00 / 0,75 = R$ 40,00
  assert.deepEqual([item[0]!.status, Number(item[0]!.custo), Number(item[0]!.preco)], ['em_revisao', 3000, 4000]);
  const doc = await acesso.comEmpresa(ctx, (tx) => tx<{ documento: string }[]>`select documento from pessoa where id = ${cliente.id}`);
  assert.equal(doc[0]!.documento, '52998224725');
  // sem cliente a troca é recusada antes de gravar
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }],
    trocas: [{ modeloId: 'iphone-13-128-estelar', imei: '356938035643825', serial: null, condicao: 'usado', bateria: null, valor: 5000, checklist, observacao: '' }],
  }), todos)), erro('TROCA_SEM_CLIENTE'));
});

test('espera: guarda, retoma com itens do banco, some ao finalizar e pode ser descartada', async () => {
  const estado = lerEstadoPdv({ linhas: [{ tipo: 'produto', id: produto, quantidade: 1, precoTexto: '50,00' }], descTipo: 'valor', descTexto: '', cliente: null, trocas: [], observacao: '' });
  const id = await acesso.comEmpresa(ctx, (tx) => guardarEspera(tx, estado, 5000, q()));
  const lista = await acesso.comEmpresa(ctx, (tx) => listarEsperas(tx));
  assert.equal(lista[0]!.id, id);
  const r = await acesso.comEmpresa(ctx, (tx) => retomarEspera(tx, id, false));
  assert.equal(r!.itens[0]!.custo, null);
  assert.equal(r!.estado.linhas.length, 1);
  assert.equal(await acesso.comEmpresa(outra, (tx) => retomarEspera(tx, id, true)), null);
  const concluir = () => acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 5000 }],
  }), todos, id));
  const resultados = await Promise.allSettled([concluir(), concluir()]);
  assert.equal(resultados.filter(r => r.status === 'fulfilled').length, 1);
  const falha = resultados.find(r => r.status === 'rejected');
  assert.ok(falha && erro('ESPERA_ENCERRADA')(falha.reason));
  assert.equal(await acesso.comEmpresa(ctx, (tx) => retomarEspera(tx, id, false)), null);
  const outraId = await acesso.comEmpresa(ctx, (tx) => guardarEspera(tx, estado, 5000, q()));
  await acesso.comEmpresa(ctx, (tx) => descartarEspera(tx, outraId));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => listarEsperas(tx))).length, 0);
  assert.throws(() => lerEstadoPdv({ linhas: [] }), erro('VENDA_VAZIA'));
});

test('cancelar: produto volta ao saldo, estorno no caixa, venda marcada; não cancela duas vezes', async () => {
  const dinheiro = () => acesso.comEmpresa(ctx, async tx => (await lerCaixa(tx, (await caixaAbertoId(tx))!))!.esperado.dinheiro);
  const inicial = await dinheiro();
  const antes = await acesso.comEmpresa(ctx, (tx) => tx<{ q: number }[]>`select quantidade as q from produto_saldo where produto_id = ${produto}`);
  const r = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'dinheiro', valor: 5000 }],
  }), todos));
  const c = await acesso.comEmpresa(ctx, (tx) => cancelarVenda(tx, r.vendaId, 'Cliente desistiu'));
  assert.equal(c.estorno, 5000);
  const depois = await acesso.comEmpresa(ctx, (tx) => tx<{ q: number }[]>`select quantidade as q from produto_saldo where produto_id = ${produto}`);
  assert.equal(depois[0]!.q, antes[0]!.q);
  const v = await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, r.vendaId, false));
  assert.equal(v!.status, 'cancelada');
  assert.equal(v!.reembolsavel, 0);
  assert.equal(v!.cancelamento!.motivo, 'Cliente desistiu');
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => cancelarVenda(tx, r.vendaId, 'de novo')), erro('VENDA_JA_CANCELADA'));
  assert.equal(await dinheiro(), inicial);
  await assert.rejects(acesso.comEmpresa(outra, (tx) => cancelarVenda(tx, r.vendaId, 'x')), erro('VENDA_NAO_ENCONTRADA'));
});
