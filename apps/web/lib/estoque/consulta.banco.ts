// Integração: lista do Estoque contra Postgres de verdade (db-test.sh), como
// o papel da aplicação. Aparelhos entram pela registrar_entrada, como no app.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { consultarEstoque } from './consulta.ts';
import { lerFiltros } from './filtros.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;

async function novaEmpresa(nome: string) {
  const authId = `auth|${randomUUID()}`;
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'dono@exemplo.com.br', authId, aceite: ACEITE_TESTE });
  return { ctx: { empresaId: c.empresaId, usuarioId: c.usuarioId }, lojaId: c.lojaId };
}

before(async () => {
  const a = await novaEmpresa('Estoque A (teste web)');
  const b = await novaEmpresa('Estoque B (teste web)');
  ctx = a.ctx;
  outra = b.ctx;
  await acesso.comEmpresa(ctx, async (tx) => {
    const [forn] = await tx<{ id: string }[]>`
      insert into pessoa (empresa_id, nome, eh_fornecedor) values (${ctx.empresaId}, 'Distribuidora 100% Boa', true) returning id`;
    const entrada = (itens: unknown[], status: string) => tx`select registrar_entrada(${tx.json({
      loja_id: a.lojaId, tipo: 'compra', fornecedor_id: forn?.id, data: '2026-11-20', custos_extras: 0, status_inicial: status,
      total: (itens as { custo: number }[]).reduce((s, i) => s + i.custo, 0), itens,
    } as never)})`;
    await entrada([
      { modelo_id: 'iphone-13-128-estelar', imei1: '352008560000389', condicao: 'seminovo', bateria: 88, custo: 200000, custo_extra: 0, preco: 250000 },
      { modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', condicao: 'seminovo', bateria: 91, custo: 210000, custo_extra: 0, preco: null },
    ], 'disponivel');
    await entrada([
      { modelo_id: 'iphone-13-128-estelar', serial: 'F2LXK9ABC1', condicao: 'usado', bateria: 79, custo: 150000, custo_extra: 0, preco: 190000 },
    ], 'em_revisao');
  });
  // a outra empresa tem um aparelho com o mesmo IMEI: não pode aparecer
  await acesso.comEmpresa(outra, async (tx) => {
    await tx`select registrar_entrada(${tx.json({
      loja_id: b.lojaId, tipo: 'compra', data: '2026-11-20', custos_extras: 0, total: 1,
      itens: [{ modelo_id: 'iphone-13-128-estelar', imei1: '352008560000389', condicao: 'seminovo', custo: 1, custo_extra: 0 }],
    } as never)})`;
  });
});

after(async () => {
  await sql.end();
});

const consultar = (p: Record<string, string>, verCusto = true) =>
  acesso.comEmpresa(ctx, (tx) => consultarEstoque(tx, lerFiltros(p), verCusto));

test('lista os aparelhos em estoque só da própria empresa', async () => {
  const r = await consultar({});
  assert.equal(r.total, 3);
  assert.equal(r.itens.length, 3);
  assert.ok(r.itens.every((i) => i.modelo === 'iPhone 13'));
  assert.equal(r.itens.filter((i) => i.imei1 === '352008560000389').length, 1);
});

test('filtra por situação', async () => {
  assert.equal((await consultar({ situacao: 'em_revisao' })).total, 1);
  assert.equal((await consultar({ situacao: 'disponivel' })).total, 2);
  assert.equal((await consultar({ situacao: 'vendido' })).total, 0);
});

test('busca por parte do IMEI, por serial e por fornecedor (com % literal)', async () => {
  const porImei = await consultar({ busca: '43809' });
  assert.deepEqual(porImei.itens.map((i) => i.imei1), ['356938035643809']);
  assert.equal((await consultar({ busca: 'f2lxk9' })).itens[0]?.serial, 'F2LXK9ABC1');
  assert.equal((await consultar({ busca: '100% Boa' })).total, 3);
  assert.equal((await consultar({ busca: '100%x' })).total, 0);
  assert.equal((await consultar({ busca: 'iphone' })).total, 3);
});

test('resumo: disponíveis, valor em custo, de venda e margem média', async () => {
  const { resumo } = await consultar({});
  assert.equal(resumo.disponiveis, 2);
  assert.equal(resumo.emEstoque, 3);
  assert.equal(resumo.valorCusto, 560000);
  assert.equal(resumo.valorVenda, 440000);
  // margem sobre os que têm preço: (440000 - 350000) / 440000 = 20,45%
  assert.equal(resumo.margemMediaBps, 2045);
});

test('sem permissão de ver custo, custo e margem não saem do servidor', async () => {
  const r = await consultar({}, false);
  assert.ok(r.itens.every((i) => i.custoTotal === null));
  assert.equal(r.resumo.valorCusto, null);
  assert.equal(r.resumo.margemMediaBps, null);
  assert.equal(r.resumo.valorVenda, 440000);
});
