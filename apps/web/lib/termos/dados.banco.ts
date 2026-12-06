// Integração: aceite dos termos no próximo acesso (B2) como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { perfisParaCadastro } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { documentosAceitos, registrarAceiteAcesso } from './dados.ts';
import { faltaAceite, VERSAO_TERMOS } from './regras.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let nova: ContextoBanco;
let antiga: ContextoBanco;

/** Loja criada antes do B1: a função do banco cria a empresa sem nenhum aceite. */
async function lojaSemAceite(nome: string): Promise<ContextoBanco> {
  const s = randomUUID();
  const [l] = await sql<{ r: { empresa_id: string; usuario_id: string } }[]>`
    select criar_empresa(${nome}, 'Loja 1', 'Dono', ${`d-${s}@exemplo.com.br`}, ${`auth|${s}`}, ${sql.json(perfisParaCadastro())}) as r`;
  assert.ok(l);
  return { empresaId: l.r.empresa_id, usuarioId: l.r.usuario_id };
}

before(async () => {
  const c = await acesso.criarEmpresa({ empresa: 'Termos nova (teste web)', loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  nova = { empresaId: c.empresaId, usuarioId: c.usuarioId };
  antiga = await lojaSemAceite('Termos antiga (teste web)');
});
after(async () => { await sql.end(); });

test('loja do cadastro com aceite: nada a pedir', async () => {
  assert.deepEqual(await acesso.comEmpresa(nova, (tx) => documentosAceitos(tx)), ['privacidade', 'termos']);
});

test('loja sem aceite: pede; aceite no acesso grava os dois documentos com origem acesso', async () => {
  assert.equal(faltaAceite(await acesso.comEmpresa(antiga, (tx) => documentosAceitos(tx))), true);
  const aceitoEm = new Date().toISOString();
  const a = { empresaId: antiga.empresaId, aceitoEm, ip: '200.100.50.25', navegador: 'Teste/1.0' };
  await acesso.comEmpresa(antiga, (tx) => registrarAceiteAcesso(tx, a));
  // enviar de novo (dois toques, duas abas) não duplica nem falha
  await acesso.comEmpresa(antiga, (tx) => registrarAceiteAcesso(tx, { ...a, aceitoEm: new Date().toISOString() }));
  assert.equal(faltaAceite(await acesso.comEmpresa(antiga, (tx) => documentosAceitos(tx))), false);
  const linhas = await acesso.comEmpresa(antiga, (tx) => tx<{ documento: string; versao: string; origem: string; usuario_id: string; ip: string; navegador: string; aceito_em: Date }[]>`
    select documento, versao, origem, usuario_id, ip, navegador, aceito_em from aceite_termos order by documento`);
  assert.deepEqual(linhas.map((l) => [l.documento, l.versao, l.origem, l.usuario_id, l.ip, l.navegador]), [
    ['privacidade', VERSAO_TERMOS, 'acesso', antiga.usuarioId, '200.100.50.25', 'Teste/1.0'],
    ['termos', VERSAO_TERMOS, 'acesso', antiga.usuarioId, '200.100.50.25', 'Teste/1.0'],
  ]);
  assert.ok(linhas.every((l) => l.aceito_em.toISOString() === aceitoEm), 'o primeiro aceite fica');
});

test('aceite de versão anterior não vale para a versão em vigor', async () => {
  const loja = await lojaSemAceite('Termos versão velha (teste web)');
  await acesso.comEmpresa(loja, (tx) => tx`insert into aceite_termos (empresa_id, documento, versao, origem)
    select ${loja.empresaId}, d, '2020-01-01', 'acesso' from unnest(array['termos', 'privacidade']) as d`);
  assert.equal(faltaAceite(await acesso.comEmpresa(loja, (tx) => documentosAceitos(tx))), true);
  assert.deepEqual(await acesso.comEmpresa(loja, (tx) => documentosAceitos(tx, '2020-01-01')), ['privacidade', 'termos']);
});

test('uma loja não vê nem grava o aceite da outra', async () => {
  const outra = await lojaSemAceite('Termos outra (teste web)');
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => documentosAceitos(tx)), []);
  await assert.rejects(acesso.comEmpresa(outra, (tx) => registrarAceiteAcesso(tx, {
    empresaId: antiga.empresaId, aceitoEm: new Date().toISOString(), ip: null, navegador: null,
  })));
});
