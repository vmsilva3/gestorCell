// Integração: caixa como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { abrirCaixa, avisoDoCaixa, caixaAbertoId, fecharCaixa, foraDoSaldoNoCaixa, historicoCaixas, lerCaixa, movimentarCaixa } from './dados.ts';
import { listarContasFinanceiras } from '../financeiro/contas.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Caixa (teste web)');
  outra = await empresa('Caixa outra (teste web)');
});
after(async () => { await sql.end(); });

const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;

test('abre com troco, suprimento e sangria mudam o dinheiro esperado; sangria não passa da gaveta', async () => {
  const id = await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 20000, q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 0, q())), erro('CAIXA_JA_ABERTO'));
  await acesso.comEmpresa(ctx, (tx) => movimentarCaixa(tx, 'suprimento', 5000, 'moedas', q()));
  await acesso.comEmpresa(ctx, (tx) => movimentarCaixa(tx, 'sangria', 10000, 'depósito', q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => movimentarCaixa(tx, 'sangria', 15001, 'demais', q())), erro('SANGRIA_MAIOR_QUE_CAIXA'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => movimentarCaixa(tx, 'sangria', 100, '  ', q())), erro('MOTIVO_OBRIGATORIO'));
  const c = await acesso.comEmpresa(ctx, (tx) => lerCaixa(tx, id));
  assert.equal(c!.esperado.dinheiro, 15000);
  assert.deepEqual(c!.movimentos.map((m) => m.tipo), ['abertura', 'suprimento', 'sangria']);
  assert.equal(await acesso.comEmpresa(outra, (tx) => caixaAbertoId(tx)), null);
  assert.equal(await acesso.comEmpresa(outra, (tx) => lerCaixa(tx, id)), null);
});

test('fecha: diferença exige motivo, fechado não aceita movimento e entra no histórico', async () => {
  const id = (await acesso.comEmpresa(ctx, (tx) => caixaAbertoId(tx)))!;
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => fecharCaixa(tx, id, { dinheiro: 14500 }, '', q())), erro('MOTIVO_OBRIGATORIO'));
  const conf = await acesso.comEmpresa(ctx, (tx) => fecharCaixa(tx, id, { dinheiro: 14500 }, 'troco dado a mais', q()));
  assert.equal(conf.total, -500);
  assert.equal(conf.diferenca.dinheiro, -500);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => fecharCaixa(tx, id, { dinheiro: 14500 }, 'x', q())), erro('CAIXA_FECHADO'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => movimentarCaixa(tx, 'suprimento', 100, '', q())), erro('CAIXA_FECHADO'));
  const c = await acesso.comEmpresa(ctx, (tx) => lerCaixa(tx, id));
  assert.deepEqual(c!.conferencia, { contado: { dinheiro: 14500, pix: 0, debito: 0, credito: 0 }, diferenca: -500, motivo: 'troco dado a mais' });
  const h = await acesso.comEmpresa(ctx, (tx) => historicoCaixas(tx));
  assert.deepEqual(h.map((x) => [x.id, x.diferenca]), [[id, -500]]);
  // sem diferença fecha sem motivo
  const novo = await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 0, q()));
  const zero = await acesso.comEmpresa(ctx, (tx) => fecharCaixa(tx, novo, { dinheiro: 0 }, '', q()));
  assert.equal(zero.precisaMotivo, false);
});

test('aviso do Financeiro: o valor avisado é o que o fechamento põe no saldo', async () => {
  const loja = await empresa('Caixa fora do saldo (teste web)');
  const saldo = async () => (await acesso.comEmpresa(loja, (tx) => listarContasFinanceiras(tx))).reduce((a, c) => a + c.saldo, 0);
  assert.equal(await acesso.comEmpresa(loja, foraDoSaldoNoCaixa), null);
  const id = await acesso.comEmpresa(loja, (tx) => abrirCaixa(tx, 10000, loja));
  assert.deepEqual(await acesso.comEmpresa(loja, foraDoSaldoNoCaixa), { pix: 0, dinheiro: 0, total: 0 });
  await acesso.comEmpresa(loja, async (tx) => {
    await tx`insert into caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) values
               (${loja.empresaId}, ${id}, 'venda', 'pix', 970000), (${loja.empresaId}, ${id}, 'venda', 'pix', 200000),
               (${loja.empresaId}, ${id}, 'venda', 'dinheiro', 50000), (${loja.empresaId}, ${id}, 'estorno', 'dinheiro', 20000),
               (${loja.empresaId}, ${id}, 'venda', 'credito', 399000)`;
    await movimentarCaixa(tx, 'suprimento', 5000, 'moedas', loja);
    await movimentarCaixa(tx, 'sangria', 15000, 'depósito', loja);
  });
  const avisado = await acesso.comEmpresa(loja, foraDoSaldoNoCaixa);
  assert.deepEqual(avisado, { pix: 1170000, dinheiro: 30000, total: 1200000 });
  assert.equal(await acesso.comEmpresa(outra, foraDoSaldoNoCaixa), null);
  const antes = await saldo();
  await acesso.comEmpresa(loja, (tx) => fecharCaixa(tx, id, {}, '', loja));
  assert.equal(await saldo() - antes, avisado!.total);
  assert.equal(await acesso.comEmpresa(loja, foraDoSaldoNoCaixa), null);
});

test('aviso do menu: fechado, aberto hoje com hora e primeiro nome, e só da própria loja', async () => {
  assert.deepEqual(await acesso.comEmpresa(ctx, avisoDoCaixa), { desde: null, quem: null, esquecido: false });
  await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 0, q()));
  const a = await acesso.comEmpresa(ctx, avisoDoCaixa);
  assert.match(a.desde!, /^\d{2}:\d{2}$/);
  assert.equal(a.quem, 'Dono');
  assert.equal(a.esquecido, false);
  assert.deepEqual(await acesso.comEmpresa(outra, avisoDoCaixa), { desde: null, quem: null, esquecido: false });
  // depois de 24 horas aberto, avisa
  const amanha = new Date(Date.now() + 25 * 3_600_000);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => avisoDoCaixa(tx, amanha))).esquecido, true);
});
