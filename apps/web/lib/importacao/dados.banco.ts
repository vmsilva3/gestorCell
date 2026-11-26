// Integração: mapa da importação como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { LIMITE_MODELOS_SALVOS, lerMapa, limparMapa, salvarMapa } from './dados.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}` });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Importação (teste web)');
  outra = await empresa('Importação outra (teste web)');
});
after(async () => { await sql.end(); });

test('limpa o mapa: campos conhecidos e só modelos do catálogo', async () => {
  const [m] = await sql<{ id: string }[]>`select id from modelo order by id limit 1`;
  const limpo = await acesso.comEmpresa(ctx, (tx) => limparMapa(tx, {
    colunas: { imei: 'imei 1', custo: 'valor', hack: 'x', cor: 42 },
    modelos: { 'texto bom': m!.id, 'texto ruim': 'nao-existe-no-catalogo', 'injecao': "x'; drop" },
  }));
  assert.deepEqual(limpo, { colunas: { imei: 'imei 1', custo: 'valor' }, modelos: { 'texto bom': m!.id } });
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => limparMapa(tx, 'lixo')), { colunas: {}, modelos: {} });
});

test('salva, junta modelos com os de antes e não aparece em outra loja', async () => {
  const ids = (await sql<{ id: string }[]>`select id from modelo order by id limit 2`).map((r) => r.id);
  await acesso.comEmpresa(ctx, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: { imei: 'imei' }, modelos: { a: ids[0]! } }, ctx.empresaId));
  await acesso.comEmpresa(ctx, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: { imei: 'imei 1', custo: 'valor' }, modelos: { b: ids[1]! } }, ctx.empresaId));
  const m = await acesso.comEmpresa(ctx, (tx) => lerMapa(tx, 'entrada_aparelhos'));
  assert.deepEqual(m, { colunas: { imei: 'imei 1', custo: 'valor' }, modelos: { a: ids[0], b: ids[1] } });
  assert.equal(await acesso.comEmpresa(outra, (tx) => lerMapa(tx, 'entrada_aparelhos')), null);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => lerMapa(tx, 'produtos')), null);
});

test(`guarda no máximo ${LIMITE_MODELOS_SALVOS} textos de modelo, os desta importação primeiro`, async () => {
  const [m] = await sql<{ id: string }[]>`select id from modelo order by id limit 1`;
  const muitos = Object.fromEntries(Array.from({ length: LIMITE_MODELOS_SALVOS + 5 }, (_, i) => [`t${i}`, m!.id]));
  await acesso.comEmpresa(outra, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: {}, modelos: muitos }, outra.empresaId));
  const salvo = await acesso.comEmpresa(outra, (tx) => lerMapa(tx, 'entrada_aparelhos'));
  assert.equal(Object.keys(salvo!.modelos).length, LIMITE_MODELOS_SALVOS);
  await acesso.comEmpresa(outra, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: {}, modelos: { novo: m!.id } }, outra.empresaId));
  const depois = await acesso.comEmpresa(outra, (tx) => lerMapa(tx, 'entrada_aparelhos'));
  assert.equal(Object.keys(depois!.modelos).length, LIMITE_MODELOS_SALVOS);
  assert.equal(depois!.modelos.novo, m!.id);
});
