// Integração: produtos por quantidade contra Postgres, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { custoMedioPonderado, ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { categoriasDaLoja, criarProduto, editarProduto, lerProduto, listarProdutos, movimentar } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let capinha: string;
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const todos = { categoria: 'todas' as const, busca: '', soAbaixoDoMinimo: false, inativos: false };

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Produtos (teste web)');
  outra = await empresa('Produtos outra (teste web)');
});
after(async () => { await sql.end(); });

test('cadastro com entrada inicial: saldo, custo médio e histórico', async () => {
  capinha = await acesso.comEmpresa(ctx, (tx) => criarProduto(tx,
    { nome: 'Capinha iPhone 13', categoria: 'acessorio', codigoBarras: '7891234567895', preco: 4990, estoqueMinimo: 5 },
    { quantidade: 10, custo: 1000 }, q()));
  const p = await acesso.comEmpresa(ctx, (tx) => lerProduto(tx, capinha, true));
  assert.equal(p?.saldo, 10);
  assert.equal(p?.custoMedio, 1000);
  assert.equal(p?.movimentos[0]?.tipo, 'entrada');
  assert.equal(p?.movimentos[0]?.quem, 'Dono');
});

test('custo médio do banco igual ao do core', async () => {
  await acesso.comEmpresa(ctx, (tx) => movimentar(tx, capinha, { tipo: 'entrada', quantidade: 5, custoUnitario: 1301, motivo: null }, q()));
  const p = await acesso.comEmpresa(ctx, (tx) => lerProduto(tx, capinha, true));
  assert.equal(p?.saldo, 15);
  assert.equal(p?.custoMedio, custoMedioPonderado(10, 1000, 5, 1301));
});

test('baixa e ajuste de contagem; saldo negativo recusado', async () => {
  await acesso.comEmpresa(ctx, (tx) => movimentar(tx, capinha, { tipo: 'baixa', quantidade: 2, custoUnitario: null, motivo: 'Perda' }, q()));
  const delta = await acesso.comEmpresa(ctx, (tx) => movimentar(tx, capinha, { tipo: 'ajuste', quantidade: 9, custoUnitario: null, motivo: 'Contagem' }, q()));
  assert.equal(delta, -4);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => movimentar(tx, capinha, { tipo: 'ajuste', quantidade: 9, custoUnitario: null, motivo: 'Contagem' }, q())), 0);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => movimentar(tx, capinha, { tipo: 'baixa', quantidade: 10, custoUnitario: null, motivo: 'Perda' }, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'SALDO_INSUFICIENTE');
  const p = await acesso.comEmpresa(ctx, (tx) => lerProduto(tx, capinha, true));
  assert.equal(p?.saldo, 9);
  assert.deepEqual(p?.movimentos.map((m) => m.quantidade), [-4, -2, 5, 10]);
});

test('lista: busca por nome ou código, abaixo do mínimo, e sem custo para quem não pode ver', async () => {
  const pelicula = await acesso.comEmpresa(ctx, (tx) => criarProduto(tx,
    { nome: 'Película 3D', categoria: 'acessorio', codigoBarras: null, preco: 2990, estoqueMinimo: 10 }, { quantidade: 3, custo: 500 }, q()));
  const porNome = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, { ...todos, busca: 'pelí' }, true));
  assert.deepEqual(porNome.map((p) => p.id), [pelicula]);
  const porCodigo = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, { ...todos, busca: '7891234567895' }, true));
  assert.deepEqual(porCodigo.map((p) => p.id), [capinha]);
  const abaixo = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, { ...todos, soAbaixoDoMinimo: true }, true));
  assert.deepEqual(abaixo.map((p) => p.nome), ['Película 3D']);
  const semCusto = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, todos, false));
  assert.ok(semCusto.every((p) => p.custoMedio === null));
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => listarProdutos(tx, todos, true)), []);
});

test('código repetido recusado; editar e desativar; outra empresa não movimenta', async () => {
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => criarProduto(tx,
    { nome: 'Outra', categoria: 'peca', codigoBarras: '7891234567895', preco: null, estoqueMinimo: 0 }, null, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'CODIGO_EM_USO');
  await acesso.comEmpresa(ctx, (tx) => editarProduto(tx, capinha,
    { nome: 'Capinha iPhone 13 transparente', categoria: 'acessorio', codigoBarras: '7891234567895', preco: 5990, estoqueMinimo: 4, ativo: false }, q()));
  const ativos = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, todos, true));
  assert.ok(!ativos.some((p) => p.id === capinha));
  const comInativos = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, { ...todos, inativos: true }, true));
  assert.equal(comInativos.find((p) => p.id === capinha)?.preco, 5990);
  await assert.rejects(acesso.comEmpresa(outra, (tx) => movimentar(tx, capinha, { tipo: 'entrada', quantidade: 1, custoUnitario: 1, motivo: null },
    { empresaId: outra.empresaId, usuarioId: outra.usuarioId })), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PRODUTO_NAO_ENCONTRADO');
});

test('outro produto com categoria da loja: busca pela categoria, filtro por tipo e sugestões', async () => {
  const caixa = await acesso.comEmpresa(ctx, (tx) => criarProduto(tx,
    { nome: 'Caixa de som JBL Go 3', categoria: 'outro', grupo: 'Fones e caixas de som', codigoBarras: null, preco: 29900, estoqueMinimo: 1 },
    { quantidade: 2, custo: 18000 }, q()));
  await acesso.comEmpresa(ctx, (tx) => criarProduto(tx,
    { nome: 'Patinete elétrico X1', categoria: 'outro', grupo: 'Mobilidade urbana', codigoBarras: null, preco: 199900, estoqueMinimo: 0 }, null, q()));
  const p = await acesso.comEmpresa(ctx, (tx) => lerProduto(tx, caixa, false));
  assert.equal(p?.categoria, 'outro');
  assert.equal(p?.grupo, 'Fones e caixas de som');
  const pelaCategoria = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, { ...todos, busca: 'caixas de som' }, false));
  assert.deepEqual(pelaCategoria.map((x) => x.nome), ['Caixa de som JBL Go 3']);
  const outros = await acesso.comEmpresa(ctx, (tx) => listarProdutos(tx, { ...todos, categoria: 'outro' }, false));
  assert.deepEqual(outros.map((x) => x.nome).sort(), ['Caixa de som JBL Go 3', 'Patinete elétrico X1']);
  // sugestões: a lista padrão da loja primeiro, depois as que a loja já usou (sem repetir)
  const sugestoes = await acesso.comEmpresa(ctx, (tx) => categoriasDaLoja(tx));
  assert.equal(sugestoes[0], 'Capas e películas');
  assert.ok(sugestoes.includes('Mobilidade urbana'));
  assert.equal(sugestoes.filter((x) => x === 'Fones e caixas de som').length, 1);
  // outra empresa não vê a categoria usada aqui
  const daOutra = await acesso.comEmpresa(outra, (tx) => categoriasDaLoja(tx));
  assert.ok(!daOutra.includes('Mobilidade urbana'));
});
