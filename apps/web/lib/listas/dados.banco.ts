// Integração: listas editáveis como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, LISTAS_PADRAO } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { adicionarItem, definirAtivoItem, lerListas, opcoesAtivas } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Listas (teste web)');
  outra = await empresa('Listas outra (teste web)');
});
after(async () => { await sql.end(); });

test('loja nova nasce com as listas padrão, na ordem do core', async () => {
  const l = await acesso.comEmpresa(ctx, (tx) => lerListas(tx));
  assert.deepEqual(l.motivo_baixa.map((i) => i.nome), [...LISTAS_PADRAO.motivo_baixa]);
  assert.deepEqual(l.defeito.map((i) => i.nome), [...LISTAS_PADRAO.defeito]);
  assert.deepEqual(l.marcador.map((i) => i.nome), [...LISTAS_PADRAO.marcador]);
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => opcoesAtivas(tx, 'origem_cliente')), [...LISTAS_PADRAO.origem_cliente]);
});

test('adiciona no fim, recusa repetido e não aparece em outra loja', async () => {
  await acesso.comEmpresa(ctx, (tx) => adicionarItem(tx, 'motivo_baixa', 'Garantia do fornecedor', q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => adicionarItem(tx, 'motivo_baixa', 'garantia do fornecedor', q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'ITEM_REPETIDO');
  const motivos = await acesso.comEmpresa(ctx, (tx) => opcoesAtivas(tx, 'motivo_baixa'));
  assert.equal(motivos.at(-1), 'Garantia do fornecedor');
  const daOutra = await acesso.comEmpresa(outra, (tx) => opcoesAtivas(tx, 'motivo_baixa'));
  assert.ok(!daOutra.includes('Garantia do fornecedor'));
});

test('desativa e reativa (inclusive adicionando de novo o mesmo nome)', async () => {
  const l = await acesso.comEmpresa(ctx, (tx) => lerListas(tx));
  const roubo = l.motivo_baixa.find((i) => i.nome === 'Roubo');
  assert.ok(roubo);
  await acesso.comEmpresa(ctx, (tx) => definirAtivoItem(tx, roubo.id, false, q()));
  assert.ok(!(await acesso.comEmpresa(ctx, (tx) => opcoesAtivas(tx, 'motivo_baixa'))).includes('Roubo'));
  await acesso.comEmpresa(ctx, (tx) => adicionarItem(tx, 'motivo_baixa', 'roubo', q()));
  assert.ok((await acesso.comEmpresa(ctx, (tx) => opcoesAtivas(tx, 'motivo_baixa'))).includes('Roubo'));
});

test('não deixa a lista sem nenhum item ativo; outra loja não altera', async () => {
  const l = await acesso.comEmpresa(ctx, (tx) => lerListas(tx));
  const ids = l.origem_cliente.map((i) => i.id);
  for (const id of ids.slice(1)) await acesso.comEmpresa(ctx, (tx) => definirAtivoItem(tx, id, false, q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => definirAtivoItem(tx, ids[0] ?? '', false, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'LISTA_VAZIA');
  await assert.rejects(acesso.comEmpresa(outra, (tx) => definirAtivoItem(tx, ids[0] ?? '', false, { empresaId: outra.empresaId, usuarioId: outra.usuarioId })),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'ITEM_NAO_ENCONTRADO');
});
