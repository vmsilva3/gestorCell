// Integração: maquininhas como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarMaquininha, definirAtiva, definirPadrao, editarMaquininha, listarMaquininhas } from './dados.ts';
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
  ctx = await empresa('Maquininhas (teste web)');
  outra = await empresa('Maquininhas outra (teste web)');
});
after(async () => { await sql.end(); });

const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const base = { debitoBps: 199, creditoBps: [349, 499], prazoDebitoDias: 1, prazoCreditoDias: 30 };

test('primeira vira padrão; nome repetido é recusado; padrão troca de uma vez', async () => {
  const azul = await acesso.comEmpresa(ctx, (tx) => criarMaquininha(tx, { ...base, nome: 'Azul' }, q()));
  const verde = await acesso.comEmpresa(ctx, (tx) => criarMaquininha(tx, { ...base, nome: 'Verde' }, q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => criarMaquininha(tx, { ...base, nome: 'azul' }, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'MAQUININHA_REPETIDA');
  let lista = await acesso.comEmpresa(ctx, (tx) => listarMaquininhas(tx));
  assert.deepEqual(lista.map((m) => [m.nome, m.padrao]), [['Azul', true], ['Verde', false]]);
  assert.deepEqual(lista[0]!.creditoBps, [349, 499]);
  await acesso.comEmpresa(ctx, (tx) => definirPadrao(tx, verde, q()));
  lista = await acesso.comEmpresa(ctx, (tx) => listarMaquininhas(tx));
  assert.deepEqual(lista.map((m) => [m.nome, m.padrao]), [['Verde', true], ['Azul', false]]);
  await acesso.comEmpresa(ctx, (tx) => editarMaquininha(tx, azul, { ...base, nome: 'Azul Pay', creditoBps: [300] }, q()));
  await acesso.comEmpresa(ctx, (tx) => definirAtiva(tx, verde, false, q()));
  const ativas = await acesso.comEmpresa(ctx, (tx) => listarMaquininhas(tx, true));
  assert.deepEqual(ativas.map((m) => [m.nome, m.creditoBps]), [['Azul Pay', [300]]]);
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => listarMaquininhas(tx)), []);
});
