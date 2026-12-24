// Integração: lista do Estoque contra Postgres de verdade (db-test.sh), como
// o papel da aplicação. Aparelhos entram pela registrar_entrada, como no app.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { contarEstoque, consultarEstoque } from './consulta.ts';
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

// Loja própria para os filtros: dois lacrados, dois seminovos, um usado e um sem preço, entrados em dias diferentes.
test('condição, preço, bateria e ordem no estoque inteiro', async () => {
  const c = await novaEmpresa('Estoque C (teste web)');
  const item = (serial: string, condicao: string, bateria: number | null, preco: number | null) =>
    ({ modelo_id: 'iphone-13-128-estelar', serial, condicao, bateria, custo: 1000, custo_extra: 0, preco });
  await acesso.comEmpresa(c.ctx, async (tx) => {
    const itens = [
      item('LACRADOSEM1', 'lacrado', null, 400000), item('LACRADOBAIXO', 'lacrado', 60, 390000),
      item('SEMI85', 'seminovo', 85, 250000), item('SEMISEM', 'seminovo', null, 240000),
      item('USADO84', 'usado', 84, 100000), item('SEMPRECO90', 'usado', 90, null),
    ];
    await tx`select registrar_entrada(${tx.json({ loja_id: c.lojaId, tipo: 'compra', data: '2026-11-20', custos_extras: 0, total: 6000, itens } as never)})`;
    const dias = { LACRADOSEM1: 5, LACRADOBAIXO: 1, SEMI85: 40, SEMISEM: 3, USADO84: 12, SEMPRECO90: 0 };
    for (const [serial, d] of Object.entries(dias)) await tx`update item_serializado set criado_em = now() - make_interval(days => ${d}::int) where serial = ${serial}`;
  });
  const ver = (p: Record<string, string | string[]>) => acesso.comEmpresa(c.ctx, async (tx) => {
    const f = lerFiltros(p);
    const r = await consultarEstoque(tx, f, false);
    assert.deepEqual(await contarEstoque(tx, f), r.contagem);
    assert.equal(r.total, r.itens.length);
    return { seriais: r.itens.map((i) => i.serial), dias: r.itens.map((i) => i.dias), contagem: r.contagem };
  });

  assert.deepEqual((await ver({ condicao: 'lacrado', ordem: 'maior_preco' })).seriais, ['LACRADOSEM1', 'LACRADOBAIXO']);
  assert.equal((await ver({ condicao: ['lacrado', 'usado'] })).contagem.total, 4);

  // os limites entram; sem preço fica de fora e é contado
  const preco = await ver({ preco_de: '1000', preco_ate: '2500', ordem: 'menor_preco' });
  assert.deepEqual(preco.seriais, ['USADO84', 'SEMISEM', 'SEMI85']);
  assert.deepEqual(preco.contagem, { total: 3, semPreco: 1, semBateria: 0 });

  // lacrado sem bateria informada passa; com bateria informada vale o número
  const bateria = await ver({ bateria: '85', ordem: 'maior_preco' });
  assert.deepEqual(bateria.seriais, ['LACRADOSEM1', 'SEMI85', 'SEMPRECO90']);
  assert.deepEqual(bateria.contagem, { total: 3, semPreco: 0, semBateria: 1 });

  // sem preço no fim, nas duas ordens
  assert.deepEqual((await ver({ ordem: 'menor_preco' })).seriais, ['USADO84', 'SEMISEM', 'SEMI85', 'LACRADOBAIXO', 'LACRADOSEM1', 'SEMPRECO90']);
  assert.deepEqual((await ver({ ordem: 'maior_preco' })).seriais, ['LACRADOSEM1', 'LACRADOBAIXO', 'SEMI85', 'SEMISEM', 'USADO84', 'SEMPRECO90']);

  const parado = await ver({ ordem: 'parado' });
  assert.deepEqual(parado.seriais, ['SEMI85', 'USADO84', 'LACRADOSEM1', 'SEMISEM', 'LACRADOBAIXO', 'SEMPRECO90']);
  assert.deepEqual(parado.dias, [40, 12, 5, 3, 1, 0]);
  assert.deepEqual((await ver({})).seriais, [...parado.seriais].reverse());

  // somam com a situação e a busca
  assert.deepEqual((await ver({ situacao: 'parados', bateria: '80' })).seriais, ['SEMI85']);
  assert.equal((await ver({ busca: 'usado84', condicao: 'seminovo' })).contagem.total, 0);
});

test('filtro e ordem valem para o estoque inteiro, não só para a página', async () => {
  const d = await novaEmpresa('Estoque D (teste web)');
  await acesso.comEmpresa(d.ctx, async (tx) => {
    // o mais barato é o primeiro a entrar: sem ordem no banco, cairia na última página
    const itens = Array.from({ length: 55 }, (_, i) => ({ modelo_id: 'iphone-13-128-estelar', serial: `PAGINA${100 + i}`, condicao: 'usado', custo: 1000, custo_extra: 0, preco: 100000 + i * 100 }));
    await tx`select registrar_entrada(${tx.json({ loja_id: d.lojaId, tipo: 'compra', data: '2026-11-20', custos_extras: 0, total: 55000, itens } as never)})`;
  });
  const ver = (p: Record<string, string>) => acesso.comEmpresa(d.ctx, (tx) => consultarEstoque(tx, lerFiltros(p), false));
  const p1 = await ver({ ordem: 'menor_preco' });
  const p2 = await ver({ ordem: 'menor_preco', pagina: '2' });
  assert.deepEqual([p1.total, p1.itens.length, p2.itens.length], [55, 50, 5]);
  assert.deepEqual([...p1.itens, ...p2.itens].map((i) => i.serial), Array.from({ length: 55 }, (_, i) => `PAGINA${100 + i}`));
  assert.equal((await ver({ preco_de: '1051' })).total, 4);
});
