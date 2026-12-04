// Integração: criar e mudar perfis contra Postgres, sem escalar privilégio.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, PERFIS_PADRAO, type Permissao } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarPerfil, editarPerfil, type Eu } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let dono: Eu;
let gerente: Eu;
let perfis: Record<string, string>;
const codigo = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;

before(async () => {
  const e = await acesso.criarEmpresa({ empresa: 'Perfis (teste web)', loja: 'Loja 1', usuario: 'Dona', email: 'dona@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  ctx = { empresaId: e.empresaId, usuarioId: e.usuarioId };
  dono = { empresaId: e.empresaId, usuarioId: e.usuarioId, permissoes: [...PERFIS_PADRAO.dono.permissoes] };
  const lista = await acesso.comEmpresa(ctx, (tx) => tx<{ id: string; nome: string }[]>`select id, nome from perfil`);
  perfis = Object.fromEntries(lista.map((p) => [p.nome, p.id]));
  const [g] = await acesso.comEmpresa(ctx, (tx) => tx<{ id: string }[]>`
    insert into usuario (empresa_id, perfil_id, nome, email) values (${e.empresaId}, ${perfis.Gerente ?? ''}, 'Gerente', 'gerente@exemplo.com.br') returning id`);
  gerente = { empresaId: e.empresaId, usuarioId: g?.id ?? '', permissoes: [...PERFIS_PADRAO.gerente.permissoes] };
});
after(async () => { await sql.end(); });

const ler = (id: string) => acesso.comEmpresa(ctx, (tx) => tx<{ nome: string; permissoes: string[] }[]>`select nome, permissoes from perfil where id = ${id}`).then((r) => r[0]);

test('cria perfil novo, audita e recusa nome repetido', async () => {
  const id = await acesso.comEmpresa(ctx, (tx) => criarPerfil(tx, { nome: 'Caixa', permissoes: ['inicio.ver', 'venda.criar'] }, dono));
  assert.deepEqual(await ler(id), { nome: 'Caixa', permissoes: ['inicio.ver', 'venda.criar'] });
  const aud = await acesso.comEmpresa(ctx, (tx) => tx`select acao from auditoria where entidade = 'perfil' and entidade_id = ${id}`);
  assert.equal(aud.length, 1);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => criarPerfil(tx, { nome: 'caixa', permissoes: ['inicio.ver'] }, dono)), codigo('PERFIL_REPETIDO'));
});

test('muda as permissões de outro perfil', async () => {
  const id = perfis.Vendedor ?? '';
  await acesso.comEmpresa(ctx, (tx) => editarPerfil(tx, id, { nome: 'Vendedor', permissoes: ['inicio.ver', 'venda.ver', 'venda.criar', 'dados.custo_lucro'] }, dono));
  assert.ok((await ler(id))?.permissoes.includes('dados.custo_lucro'));
});

test('sem escalar: gerente não dá o que não tem, não mexe no Dono nem no próprio perfil', async () => {
  const acima: Permissao[] = ['inicio.ver', 'config.assinatura'];
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => criarPerfil(tx, { nome: 'Sócio', permissoes: acima }, gerente)), codigo('PERFIL_ACIMA'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => editarPerfil(tx, perfis.Técnico ?? '', { nome: 'Técnico', permissoes: acima }, gerente)), codigo('PERFIL_ACIMA'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => editarPerfil(tx, perfis.Dono ?? '', { nome: 'Dono', permissoes: ['inicio.ver'] }, gerente)), codigo('SEM_PERMISSAO'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => editarPerfil(tx, perfis.Gerente ?? '', { nome: 'Gerente', permissoes: ['inicio.ver'] }, gerente)), codigo('SEM_PERMISSAO'));
  // a dona também não muda o próprio perfil (não tira o próprio acesso)
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => editarPerfil(tx, perfis.Dono ?? '', { nome: 'Dono', permissoes: ['inicio.ver'] }, dono)), codigo('SEM_PERMISSAO'));
  // dentro do que tem, o gerente muda o Técnico
  await acesso.comEmpresa(ctx, (tx) => editarPerfil(tx, perfis.Técnico ?? '', { nome: 'Técnico', permissoes: ['inicio.ver', 'os.ver', 'os.criar'] }, gerente));
});

test('perfil de outra loja não aparece', async () => {
  const outra = await acesso.criarEmpresa({ empresa: 'Outra (perfis)', loja: 'L', usuario: 'O', email: 'o@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  const eu2: Eu = { empresaId: outra.empresaId, usuarioId: outra.usuarioId, permissoes: [...PERFIS_PADRAO.dono.permissoes] };
  await assert.rejects(acesso.comEmpresa({ empresaId: outra.empresaId, usuarioId: outra.usuarioId }, (tx) => editarPerfil(tx, perfis.Vendedor ?? '', { nome: 'X', permissoes: ['inicio.ver'] }, eu2)), codigo('PERFIL_NAO_ENCONTRADO'));
});
