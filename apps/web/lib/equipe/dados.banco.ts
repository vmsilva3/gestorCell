// Integração: equipe contra Postgres, com um Convidador falso (sem e-mail).
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, PERFIS_PADRAO } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { convidar, definirAtivo, definirBaseComissao, definirComissao, listarEquipe, mudarPerfil, reenviarConvite, type Convidador, type QuemSou } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let dono: QuemSou;
let perfis: Record<string, string>;

class ConvidadorFalso implements Convidador {
  convidados: string[] = [];
  removidos: string[] = [];
  bloqueios: [string, boolean][] = [];
  falharConvite = false;
  async convidar(email: string) {
    if (this.falharConvite) throw new ErroDominio('CONVITE_FALHOU', 'falhou');
    this.convidados.push(email);
    return { authId: `auth|${randomUUID()}` };
  }
  async reenviar(email: string) { this.convidados.push(email); }
  async remover(id: string) { this.removidos.push(id); }
  async bloquear(id: string, b: boolean) { this.bloqueios.push([id, b]); }
  async situacoes() { return new Map(); }
}
let c: ConvidadorFalso;

before(async () => {
  const e = await acesso.criarEmpresa({ empresa: 'Equipe (teste web)', loja: 'Loja 1', usuario: 'Dona', email: 'dona@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  ctx = { empresaId: e.empresaId, usuarioId: e.usuarioId };
  dono = { empresaId: e.empresaId, usuarioId: e.usuarioId, permissoes: [...PERFIS_PADRAO.dono.permissoes] };
  const lista = await acesso.comEmpresa(ctx, (tx) => tx<{ id: string; nome: string }[]>`select id, nome from perfil`);
  perfis = Object.fromEntries(lista.map((p) => [p.nome, p.id]));
});
beforeEach(() => { c = new ConvidadorFalso(); });
after(async () => { await sql.end(); });

const conv = (email: string, perfil: string, quem: QuemSou = dono) =>
  acesso.comEmpresa(ctx, (tx) => convidar(tx, { nome: 'Pessoa', email, perfilId: perfis[perfil] ?? '' }, quem, c, 'http://x/auth/convite'));

test('convida: grava, liga ao login, audita e aparece na equipe', async () => {
  const id = await conv('vendas@exemplo.com.br', 'Vendedor');
  assert.deepEqual(c.convidados, ['vendas@exemplo.com.br']);
  const { membros } = await acesso.comEmpresa(ctx, (tx) => listarEquipe(tx));
  const m = membros.find((x) => x.id === id);
  assert.equal(m?.perfilNome, 'Vendedor');
  assert.match(m?.authId ?? '', /^auth\|/);
  const [aud] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from auditoria where acao = 'convidar' and entidade_id = ${id}`);
  assert.equal(aud?.n, 1);
});

test('e-mail repetido na equipe é recusado sem mandar convite', async () => {
  await assert.rejects(conv('VENDAS@exemplo.com.br', 'Vendedor'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'EMAIL_NA_EQUIPE');
  assert.deepEqual(c.convidados, []);
});

test('convite que falha não deixa ninguém gravado', async () => {
  c.falharConvite = true;
  await assert.rejects(conv('falha@exemplo.com.br', 'Técnico'), ErroDominio);
  const [n] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from usuario where email = 'falha@exemplo.com.br'`);
  assert.equal(n?.n, 0);
});

test('gerente não dá o perfil de dono nem mexe na dona', async () => {
  const idGerente = await conv('gerente@exemplo.com.br', 'Gerente');
  const gerente: QuemSou = { empresaId: ctx.empresaId, usuarioId: idGerente, permissoes: [...PERFIS_PADRAO.gerente.permissoes] };
  await assert.rejects(conv('novo-dono@exemplo.com.br', 'Dono', gerente), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PERFIL_ACIMA');
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => definirAtivo(tx, ctx.usuarioId, false, gerente, c)),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'SEM_PERMISSAO');
  // mas convida vendedor
  await conv('vendas2@exemplo.com.br', 'Vendedor', gerente);
});

test('ninguém altera o próprio acesso', async () => {
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => mudarPerfil(tx, ctx.usuarioId, perfis.Vendedor ?? '', dono)),
    (e: unknown) => e instanceof ErroDominio && /próprio acesso/.test(e.message));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => definirAtivo(tx, ctx.usuarioId, false, dono, c)), ErroDominio);
});

test('mudar perfil, desativar (bloqueia login) e reativar', async () => {
  const id = await conv('tecnico@exemplo.com.br', 'Técnico');
  await acesso.comEmpresa(ctx, (tx) => mudarPerfil(tx, id, perfis.Vendedor ?? '', dono));
  await acesso.comEmpresa(ctx, (tx) => definirAtivo(tx, id, false, dono, c));
  let { membros } = await acesso.comEmpresa(ctx, (tx) => listarEquipe(tx));
  let m = membros.find((x) => x.id === id);
  assert.equal(m?.perfilNome, 'Vendedor');
  assert.equal(m?.ativo, false);
  assert.deepEqual(c.bloqueios.map(([, b]) => b), [true]);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => reenviarConvite(tx, id, dono, c, 'x')),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'USUARIO_DESATIVADO');
  await acesso.comEmpresa(ctx, (tx) => definirAtivo(tx, id, true, dono, c));
  ({ membros } = await acesso.comEmpresa(ctx, (tx) => listarEquipe(tx)));
  m = membros.find((x) => x.id === id);
  assert.equal(m?.ativo, true);
  assert.deepEqual(c.bloqueios.map(([, b]) => b), [true, false]);
  // usuário desativado não tem sessão
  await acesso.comEmpresa(ctx, (tx) => definirAtivo(tx, id, false, dono, c));
  assert.equal(await acesso.buscarSessao(m?.authId ?? ''), null);
});

test('comissão: grava o percentual de outra pessoa, audita, recusa a própria; base da loja', async () => {
  const id = await conv('comissao@exemplo.com.br', 'Vendedor');
  await acesso.comEmpresa(ctx, (tx) => definirComissao(tx, id, 500, 3000, dono));
  const { membros, comissaoBase } = await acesso.comEmpresa(ctx, (tx) => listarEquipe(tx));
  const m = membros.find((x) => x.id === id);
  assert.equal(m?.comissaoVendaBps, 500);
  assert.equal(m?.comissaoServicoBps, 3000);
  assert.equal(comissaoBase, 'lucro');
  const [aud] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from auditoria where acao = 'mudar_comissao' and entidade_id = ${id}`);
  assert.equal(aud?.n, 1);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => definirComissao(tx, dono.usuarioId, 9000, 0, dono)), (e: unknown) => e instanceof ErroDominio && e.codigo === 'SEM_PERMISSAO');
  await acesso.comEmpresa(ctx, (tx) => definirBaseComissao(tx, 'total', dono));
  const depois = await acesso.comEmpresa(ctx, (tx) => listarEquipe(tx));
  assert.equal(depois.comissaoBase, 'total');
});
