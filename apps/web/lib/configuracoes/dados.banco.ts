// Integração: Configurações como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { definirNumeracao, lerConfiguracoes, salvarDadosLoja } from './dados.ts';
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
  ctx = await empresa('Config (teste web)');
  outra = await empresa('Config outra (teste web)');
});

after(async () => {
  await sql.end();
});

test('lê dados, numeração e perfis da empresa', async () => {
  const c = await acesso.comEmpresa(ctx, (tx) => lerConfiguracoes(tx));
  assert.deepEqual(c.empresa, { nome: 'Config (teste web)', cnpj: null });
  assert.deepEqual(c.numeracao, { venda: 1, os: 1, entrada: 1 });
  assert.deepEqual(c.perfis.map((p) => p.nome), ['Dono', 'Gerente', 'Vendedor', 'Técnico']);
  assert.equal(c.perfis[0]?.usuarios, 1);
});

test('salva nome e CNPJ alfanumérico, com auditoria; outra empresa não muda', async () => {
  await acesso.comEmpresa(ctx, (tx) => salvarDadosLoja(tx, { nome: 'Loja Nova', cnpj: '12ABC34501DE35' }, q()));
  const c = await acesso.comEmpresa(ctx, (tx) => lerConfiguracoes(tx));
  assert.deepEqual(c.empresa, { nome: 'Loja Nova', cnpj: '12ABC34501DE35' });
  const [aud] = await acesso.comEmpresa(ctx, (tx) => tx<{ antes: string }[]>`
    select dados -> 'antes' ->> 'nome' as antes from auditoria where entidade = 'empresa' and acao = 'alterar'`);
  assert.equal(aud?.antes, 'Config (teste web)');
  const o = await acesso.comEmpresa(outra, (tx) => lerConfiguracoes(tx));
  assert.equal(o.empresa.nome, 'Config outra (teste web)');
});

test('numeração: continua a sequência e não volta para trás', async () => {
  await acesso.comEmpresa(ctx, (tx) => definirNumeracao(tx, 'venda', 1271, q()));
  const c = await acesso.comEmpresa(ctx, (tx) => lerConfiguracoes(tx));
  assert.equal(c.numeracao.venda, 1271);
  await assert.rejects(
    acesso.comEmpresa(ctx, (tx) => definirNumeracao(tx, 'venda', 1000, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'NUMERACAO_MENOR',
  );
  const [n] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select proximo_numero('venda')::int as n`);
  assert.equal(n?.n, 1271);
});
