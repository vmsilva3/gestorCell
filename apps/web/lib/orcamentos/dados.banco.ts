// Integração: orçamento de venda do PDV até a venda, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarMaquininha } from '../maquininhas/dados.ts';
import { criarProduto } from '../produtos/dados.ts';
import { cancelarVenda, criarClienteRapido, finalizarVenda } from '../vendas/dados.ts';
import { guardarEspera, lerEstadoPdv, retomarEspera } from '../vendas/espera.ts';
import type { Carrinho } from '../vendas/regras.ts';
import { cancelarOrcamento, contarAceitos, listarOrcamentos, orcamentoParaEnviar, retomarOrcamento, salvarOrcamento, tokenDoOrcamento } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco;
let aparelho: string;
let pendente: string;
let produto: string;
let clienteId: string;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const dono = { editarPreco: true, descontoAcimaDoLimite: true };
const vendedor = { editarPreco: false, descontoAcimaDoLimite: false };
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
const estado = (extra: Record<string, unknown> = {}) => lerEstadoPdv({
  linhas: [{ tipo: 'aparelho', id: aparelho, quantidade: 1, precoTexto: '1,00' }, { tipo: 'produto', id: produto, quantidade: 2, precoTexto: '50,00' }],
  descTipo: 'valor', descTexto: '', cliente: { id: clienteId, nome: 'Nome trocado na tela' }, trocas: [], observacao: '', ...extra,
});
const carrinho = (preco: number): Carrinho => ({
  linhas: [{ tipo: 'aparelho', id: aparelho, quantidade: 1, preco }, { tipo: 'produto', id: produto, quantidade: 2, preco: 5000 }],
  desconto: null, pagamentos: [{ forma: 'pix', valor: preco + 10000 }], trocas: [], clienteId, cpfCliente: null, observacao: '',
});

const contarVendas = async () => (await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from venda`))[0]!.n;

before(async () => {
  ctx = await empresa('Orçamentos (teste web)');
  outra = await empresa('Orçamentos outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: ctx.lojaId, tipo: 'ajuste', data: '2026-11-20', custos_extras: 0, total: 370000, status_inicial: 'disponivel',
      itens: [
        { modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', condicao: 'seminovo', custo: 220000, custo_extra: 0, preco: 300000 },
        { modelo_id: 'iphone-13-128-estelar', condicao: 'usado', custo: 150000, custo_extra: 0, preco: 200000 },
      ],
    } as never)}) as r`;
    const itens = await tx<{ id: string; imei1: string | null }[]>`select id, imei1 from item_serializado where entrada_id = ${r!.r.entrada_id}`;
    aparelho = itens.find((i) => i.imei1)!.id;
    pendente = itens.find((i) => !i.imei1)!.id;
    produto = await criarProduto(tx, { nome: 'Capinha', categoria: 'acessorio', codigoBarras: '7891234567895', preco: 5000, estoqueMinimo: 0 }, { quantidade: 5, custo: 1000 }, q());
    await criarMaquininha(tx, { nome: 'Azul', debitoBps: 199, creditoBps: [349, 499, 960], prazoDebitoDias: 1, prazoCreditoDias: 30 }, q());
    clienteId = (await criarClienteRapido(tx, { nome: 'Carla Dias', whatsapp: '(11) 95555-4444', origem: '' }, q())).id;
    await abrirCaixa(tx, 0, q());
  });
});
after(async () => { await sql.end(); });

test('do PDV ao link: preço e cliente do banco, aceite sem login, vira venda uma vez só', async () => {
  const { id, numero } = await acesso.comEmpresa(ctx, (tx) => salvarOrcamento(tx, estado(), 7, vendedor, q()));
  assert.equal(numero, 1);
  const [o] = await acesso.comEmpresa(ctx, (tx) => listarOrcamentos(tx));
  assert.deepEqual([o!.situacao, o!.total, o!.cliente!.nome, o!.resumo.parcelado!.parcelas], ['aberto', 310000, 'Carla Dias', 3]);

  const { token } = await acesso.comEmpresa(ctx, (tx) => orcamentoParaEnviar(tx, id));
  const publico = await acesso.lerOrcamentoPublico(token);
  assert.deepEqual([publico!.numero, publico!.status, publico!.vencido, publico!.resumo.total], [1, 'aberto', false, 310000]);
  assert.ok(!JSON.stringify(publico).includes('356938035643809'));
  assert.equal(await acesso.lerOrcamentoPublico('x'.repeat(43)), null);
  await assert.rejects(acesso.aceitarOrcamentoPublico('curto'), erro('ORCAMENTO_NAO_ENCONTRADO'));
  await acesso.aceitarOrcamentoPublico(token);
  assert.equal(await acesso.comEmpresa(ctx, contarAceitos), 1);
  assert.equal(await acesso.comEmpresa(outra, contarAceitos), 0);
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => listarOrcamentos(tx)), []);

  // preço de tabela mudou depois: quem não edita preço é avisado
  await acesso.comEmpresa(ctx, (tx) => tx`update item_serializado set preco = 320000 where id = ${aparelho}`);
  const r = await acesso.comEmpresa(ctx, (tx) => retomarOrcamento(tx, id, false, false));
  assert.deepEqual([r!.orcamento.precoMudou, r!.orcamento.vencido, r!.indisponiveis, r!.itens.length], [true, false, 0, 2]);
  assert.equal(r!.estado.linhas[0]!.precoTexto, '3.000,00');
  assert.equal((await acesso.comEmpresa(ctx, (tx) => retomarOrcamento(tx, id, true, true)))!.orcamento.precoMudou, false);
  assert.equal(await acesso.comEmpresa(outra, (tx) => retomarOrcamento(tx, id, true, true)), null);

  const v = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho(300000), dono, null, id));
  const [vendido] = await acesso.comEmpresa(ctx, (tx) => listarOrcamentos(tx));
  assert.deepEqual([vendido!.situacao, vendido!.venda!.id], ['vendido', v.vendaId]);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => retomarOrcamento(tx, id, true, true)), null);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => cancelarOrcamento(tx, id)), erro('ORCAMENTO_FECHADO'));
});

test('orçamento já fechado desfaz a venda inteira; item vendido sai do carrinho', async () => {
  const so = estado({ linhas: [{ tipo: 'produto', id: produto, quantidade: 1, precoTexto: '' }], cliente: null });
  const { id } = await acesso.comEmpresa(ctx, (tx) => salvarOrcamento(tx, so, 3, vendedor, q()));
  await assert.rejects(acesso.comEmpresa(outra, (tx) => cancelarOrcamento(tx, id)), erro('ORCAMENTO_FECHADO'));
  await acesso.comEmpresa(ctx, (tx) => cancelarOrcamento(tx, id));
  const antes = await contarVendas();
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, {
    ...carrinho(0), linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 5000 }],
  }, dono, null, id)), erro('ORCAMENTO_FECHADO'));
  assert.equal(await contarVendas(), antes);
  // o aparelho já foi vendido no teste anterior
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => salvarOrcamento(tx, estado(), 7, dono, q())), erro('ITEM_INDISPONIVEL'));
  await assert.rejects(acesso.comEmpresa(outra, (tx) => salvarOrcamento(tx, so, 7, dono, { empresaId: outra.empresaId, usuarioId: outra.usuarioId })), erro('ITEM_INDISPONIVEL'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => salvarOrcamento(tx, estado({ cliente: { id: randomUUID(), nome: 'X' }, linhas: so.linhas }), 7, dono, q())), erro('CLIENTE_NAO_ENCONTRADO'));
});

test('venda cancelada: o orçamento e o link do cliente aparecem como cancelados', async () => {
  const so = estado({ linhas: [{ tipo: 'produto', id: produto, quantidade: 1, precoTexto: '' }] });
  const { id } = await acesso.comEmpresa(ctx, (tx) => salvarOrcamento(tx, so, 7, vendedor, q()));
  const v = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, {
    ...carrinho(0), linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 5000 }],
  }, dono, null, id));
  const { token } = await acesso.comEmpresa(ctx, (tx) => orcamentoParaEnviar(tx, id));
  assert.equal((await acesso.lerOrcamentoPublico(token))!.status, 'vendido');
  await acesso.comEmpresa(ctx, (tx) => cancelarVenda(tx, v.vendaId, 'Cliente desistiu'));
  assert.equal((await acesso.lerOrcamentoPublico(token))!.status, 'cancelado');
  const o = (await acesso.comEmpresa(ctx, (tx) => listarOrcamentos(tx))).find((x) => x.id === id)!;
  assert.deepEqual([o.situacao, o.venda!.cancelada], ['cancelado', true]);
  await assert.rejects(acesso.aceitarOrcamentoPublico(token), erro('ORCAMENTO_FECHADO'));
});

test('troca pelo catálogo e espera com IMEI pendente', async () => {
  const troca = { modeloTexto: 'iPhone 13 128 GB Estelar', imei: '356938035643817', valorTexto: '20,00', checklist: {} };
  const { id } = await acesso.comEmpresa(ctx, (tx) => salvarOrcamento(tx, estado({ linhas: [{ tipo: 'produto', id: produto, quantidade: 1, precoTexto: '' }], trocas: [troca] }), 7, vendedor, q()));
  const o = (await acesso.comEmpresa(ctx, (tx) => listarOrcamentos(tx))).find((x) => x.id === id)!;
  assert.deepEqual([o.total, o.resumo.trocas], [3000, [{ descricao: 'iPhone 13 128 GB Estelar', valor: 2000 }]]);

  const e = await acesso.comEmpresa(ctx, (tx) => guardarEspera(tx, estado({ linhas: [{ tipo: 'aparelho', id: pendente, quantidade: 1, precoTexto: '' }] }), 200000, q()));
  const r = await acesso.comEmpresa(ctx, (tx) => retomarEspera(tx, e, true));
  assert.equal(r!.itens[0]!.pendente, true);
  assert.match(r!.itens[0]!.detalhe, /^IMEI pendente · /);
});

test('link do orçamento: o mesmo enquanto abre; "Gerar link novo" troca e o anterior para de abrir', async () => {
  // um orçamento dos testes anteriores (o aparelho deles já foi vendido)
  const [o] = await acesso.comEmpresa(ctx, (tx) => listarOrcamentos(tx));
  const id = o!.id;
  const { token } = await acesso.comEmpresa(ctx, (tx) => orcamentoParaEnviar(tx, id));
  assert.equal(await acesso.comEmpresa(ctx, (tx) => tokenDoOrcamento(tx, id)), token);
  const novo = await acesso.comEmpresa(ctx, (tx) => tokenDoOrcamento(tx, id, true));
  assert.notEqual(novo, token);
  assert.equal(await acesso.lerOrcamentoPublico(token), null);
  assert.ok(await acesso.lerOrcamentoPublico(novo));
  // outra loja não troca o link de orçamento que não é dela
  await assert.rejects(acesso.comEmpresa(outra, (tx) => tokenDoOrcamento(tx, id, true)), erro('ORCAMENTO_NAO_ENCONTRADO'));
});
