// Integração: mudar o preço de vários aparelhos, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, type MudancaPreco } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { darBaixa, lerFicha } from '../aparelho/ficha.ts';
import { aparelhosParaMudarPreco } from './consulta.ts';
import { lerFiltros } from './filtros.ts';
import { mudarPrecos } from './mudar-precos.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
const cod = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;
const baixar100: MudancaPreco = { tipo: 'baixar', unidade: 'reais', valor: 10000 };

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Ana Dona', email: 'a@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { ctx: { empresaId: c.empresaId, usuarioId: c.usuarioId }, lojaId: c.lojaId };
}

before(async () => {
  const a = await empresa('Preços A (teste web)');
  ctx = a.ctx;
  outra = (await empresa('Preços B (teste web)')).ctx;
  const item = (serial: string, custo: number, preco: number | null) =>
    ({ modelo_id: 'iphone-13-128-estelar', serial, condicao: 'usado', custo, custo_extra: 0, preco });
  await acesso.comEmpresa(ctx, (tx) => tx`select registrar_entrada(${tx.json({
    loja_id: a.lojaId, tipo: 'compra', data: '2026-11-20', custos_extras: 0, status_inicial: 'disponivel', total: 500000,
    itens: [item('PRECOAAA1', 200000, 259000), item('PRECOBBB2', 200000, 205000), item('PRECOCCC3', 100000, null)],
  } as never)})`);
});

after(async () => {
  await sql.end();
});

const listar = async (p: Record<string, string> = {}, verCusto = true, c = ctx) =>
  (await acesso.comEmpresa(c, (tx) => aparelhosParaMudarPreco(tx, lerFiltros(p), verCusto))).aparelhos;
const um = async (serial: string) => (await listar({ busca: serial }))[0]!;
const mudar = (itens: { id: string; preco: number | null }[], mudanca: MudancaPreco, c = ctx) =>
  acesso.comEmpresa(c, (tx) => mudarPrecos(tx, { itens: itens.map((i) => ({ id: i.id, precoDe: i.preco })), mudanca }, c));

test('lista o que o filtro mostra; o custo só sai com permissão', async () => {
  assert.equal((await listar()).length, 3);
  assert.deepEqual((await listar({ preco_de: '2.500' })).map((a) => [a.serial, a.preco, a.custoTotal]), [['PRECOAAA1', 259000, 200000]]);
  assert.ok((await listar({}, false)).every((a) => a.custoTotal === null));
  assert.equal((await listar({ situacao: 'vendido' })).length, 0);
  assert.equal((await listar({}, true, outra)).length, 0);
});

test('muda todos juntos, aceita abaixo do custo e grava o histórico de cada um', async () => {
  const [a, b] = [await um('PRECOAAA1'), await um('PRECOBBB2')];
  assert.equal(await mudar([a, b], baixar100), 2);
  assert.equal((await um('PRECOAAA1')).preco, 249000);
  assert.equal((await um('PRECOBBB2')).preco, 195000);
  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, a.id, true));
  const ev = f?.historico.filter((h) => h.oQue.startsWith('Preço'));
  assert.deepEqual(ev?.map((h) => [h.oQue, h.quem]), [['Preço: R$ 2.590,00 → R$ 2.490,00', 'Ana Dona']]);
});

test('preço visto diferente do atual: nada é salvo', async () => {
  const [a, b] = [await um('PRECOAAA1'), await um('PRECOBBB2')];
  await assert.rejects(mudar([a, { ...b, preco: 205000 }], baixar100), cod('PRECOS_DESATUALIZADOS'));
  assert.equal((await um('PRECOAAA1')).preco, 249000);
});

test('sem preço só aceita preço fixo, e quem já tem o preço não grava de novo', async () => {
  const [a, c] = [await um('PRECOAAA1'), await um('PRECOCCC3')];
  await assert.rejects(mudar([a, c], baixar100), cod('SEM_PRECO'));
  assert.equal(await mudar([a, c], { tipo: 'fixo', valor: 249000 }), 1);
  assert.equal((await um('PRECOCCC3')).preco, 249000);
});

test('preço zerado é recusado e nada muda', async () => {
  const a = await um('PRECOAAA1');
  await assert.rejects(mudar([a], { tipo: 'baixar', unidade: 'reais', valor: 249000 }), cod('PRECO_INVALIDO'));
  assert.equal((await um('PRECOAAA1')).preco, 249000);
});

test('outra empresa não alcança o aparelho; o que saiu do estoque trava a mudança', async () => {
  const [a, b] = [await um('PRECOAAA1'), await um('PRECOBBB2')];
  await assert.rejects(mudar([a], baixar100, outra), cod('APARELHO_NAO_ENCONTRADO'));
  await acesso.comEmpresa(ctx, (tx) => darBaixa(tx, b.id, 'Perda', ctx));
  await assert.rejects(mudar([a, b], baixar100), cod('PRECOS_DESATUALIZADOS'));
  assert.equal((await um('PRECOAAA1')).preco, 249000);
});
