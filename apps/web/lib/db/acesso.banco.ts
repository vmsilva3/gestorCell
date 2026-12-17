// Testes de integração: rodam pelo scripts/db-test.sh como o papel da
// aplicação (membro de gestorcell_app, sem ser dono das tabelas), num banco
// descartável com as migrações aplicadas. Conexão pelas variáveis PG*.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, PERFIS_PADRAO, perfisParaCadastro } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from './acesso.ts';
import { ErroBancoInesperado } from './erros.ts';
import { criarCliente } from './conexao.ts';
import { ACEITE_TESTE } from './aceite-teste.ts';

// Uma conexão só: prova que o contexto de uma transação não sobra para a próxima.
const sql = criarCliente(undefined, { max: 1 });
const { comEmpresa, buscarSessao, criarEmpresa, registrarErroCliente, registrarEventoStripe } = criarAcesso(sql);

let a: ContextoBanco & { lojaId: string };
let b: ContextoBanco & { lojaId: string };

async function cadastrar(nome: string) {
  const sufixo = randomUUID();
  // Objeto via sql.json: string num parâmetro jsonb seria codificada de novo (vira texto, não lista).
  const perfis = perfisParaCadastro();
  const [linha] = await sql<{ r: { empresa_id: string; loja_id: string; usuario_id: string } }[]>`
    select criar_empresa(${nome}, 'Loja 1', 'Dono', ${`dono-${sufixo}@exemplo.com.br`}, ${`auth|${sufixo}`},
                         ${sql.json(perfis)}) as r`;
  assert.ok(linha);
  return { empresaId: linha.r.empresa_id, usuarioId: linha.r.usuario_id, lojaId: linha.r.loja_id };
}

before(async () => {
  const [eu] = await sql<{ superusuario: boolean; app: boolean }[]>`
    select r.rolsuper as superusuario, pg_has_role(current_user, 'gestorcell_app', 'MEMBER') as app
    from pg_roles r where r.rolname = current_user`;
  assert.ok(eu && eu.app && !eu.superusuario, 'rode como membro de gestorcell_app, sem superusuário');
  a = await cadastrar('Empresa A (teste web)');
  b = await cadastrar('Empresa B (teste web)');
});

after(async () => {
  await sql.end();
});

test('cada empresa só enxerga as próprias lojas', async () => {
  const lojasA = await comEmpresa(a, (tx) => tx<{ id: string }[]>`select id from loja`);
  const lojasB = await comEmpresa(b, (tx) => tx<{ id: string }[]>`select id from loja`);
  assert.deepEqual(lojasA.map((l) => l.id), [a.lojaId]);
  assert.deepEqual(lojasB.map((l) => l.id), [b.lojaId]);
});

test('empresa e usuário ficam definidos dentro da transação', async () => {
  const [ctx] = await comEmpresa(a, (tx) => tx<{ empresa: string; usuario: string }[]>`
    select empresa_atual()::text as empresa, usuario_atual()::text as usuario`);
  assert.deepEqual(ctx, { empresa: a.empresaId, usuario: a.usuarioId });
});

test('o contexto some no fim da transação (seguro com pool)', async () => {
  await comEmpresa(a, (tx) => tx`select 1`);
  const [depois] = await sql<{ empresa: string | null; usuario: string | null; lojas: number }[]>`
    select nullif(current_setting('app.empresa_id', true), '') as empresa,
           nullif(current_setting('app.usuario_id', true), '') as usuario,
           (select count(*) from loja)::int as lojas`;
  assert.deepEqual(depois, { empresa: null, usuario: null, lojas: 0 });
});

test('erro dentro da transação desfaz tudo', async () => {
  const nome = `Cliente ${randomUUID()}`;
  await assert.rejects(
    comEmpresa(a, async (tx) => {
      await tx`insert into pessoa (empresa_id, nome, eh_cliente) values (${a.empresaId}, ${nome}, true)`;
      throw new Error('falha depois de gravar');
    }),
    /falha depois de gravar/,
  );
  const [{ total } = { total: -1 }] = await comEmpresa(a, (tx) =>
    tx<{ total: number }[]>`select count(*)::int as total from pessoa where nome = ${nome}`);
  assert.equal(total, 0);
});

test('não grava dado de outra empresa mesmo pedindo', async () => {
  await assert.rejects(
    comEmpresa(a, (tx) => tx`insert into pessoa (empresa_id, nome, eh_cliente) values (${b.empresaId}, 'Intruso', true)`),
    // A recusa precisa vir da RLS, não de outra regra da tabela.
    (e: unknown) => e instanceof ErroBancoInesperado && /row-level security/.test(String((e.cause as Error).message)),
  );
  const [{ total } = { total: -1 }] = await comEmpresa(b, (tx) =>
    tx<{ total: number }[]>`select count(*)::int as total from pessoa where nome = 'Intruso'`);
  assert.equal(total, 0);
});

test('erro do banco com código vira ErroDominio', async () => {
  await assert.rejects(
    comEmpresa(a, (tx) => tx`select definir_numeracao('venda', 0)`),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'NUMERACAO_MENOR',
  );
});

test('contexto inválido é recusado antes de ir ao banco', async () => {
  await assert.rejects(
    comEmpresa({ empresaId: "x' or '1'='1", usuarioId: a.usuarioId }, (tx) => tx`select 1`),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'CONTEXTO_INVALIDO',
  );
});

test('bigint chega como number inteiro', async () => {
  const [linha] = await comEmpresa(a, (tx) => tx<{ v: number }[]>`select 123456789012::bigint as v`);
  assert.equal(linha?.v, 123456789012);
});

test('buscarSessao acha empresa, usuário e permissões pelo login', async () => {
  const sufixo = randomUUID();
  const perfis = perfisParaCadastro();
  const [linha] = await sql<{ r: { empresa_id: string; usuario_id: string } }[]>`
    select criar_empresa('Empresa C (teste web)', 'Loja 1', 'Carla', ${`carla-${sufixo}@exemplo.com.br`},
                         ${`auth|${sufixo}`}, ${sql.json(perfis)}) as r`;
  const s = await buscarSessao(`auth|${sufixo}`);
  assert.ok(s && linha);
  assert.equal(s.empresaId, linha.r.empresa_id);
  assert.equal(s.usuarioId, linha.r.usuario_id);
  assert.equal(s.empresaNome, 'Empresa C (teste web)');
  assert.equal(s.usuarioNome, 'Carla');
  assert.equal(s.perfilNome, 'Dono');
  assert.deepEqual([...s.permissoes].sort(), [...PERFIS_PADRAO.dono.permissoes].sort());
  // loja nova já começa liberada, no teste de 7 dias (0063)
  assert.equal(s.situacao, 'liberada');
});

test('a aplicação não aprova loja: só quem está em administrador_plataforma', async () => {
  const acesso = criarAcesso(sql);
  assert.equal(await acesso.ehAdministradorPlataforma('carla@exemplo.com.br'), false);
  await assert.rejects(() => acesso.lojasDaPlataforma('carla@exemplo.com.br'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'SEM_PERMISSAO');
  await assert.rejects(() => acesso.decidirLiberacao('carla@exemplo.com.br', randomUUID(), 'liberada'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'SEM_PERMISSAO');
  await assert.rejects(() => acesso.definirCortesia('carla@exemplo.com.br', randomUUID(), true), (e: unknown) => e instanceof ErroDominio && e.codigo === 'SEM_PERMISSAO');
  await assert.rejects(() => acesso.definirCortesia('carla@exemplo.com.br', 'nao-e-uuid', true), (e: unknown) => e instanceof ErroDominio && e.codigo === 'LOJA_NAO_ENCONTRADA');
});

test('buscarSessao devolve null para login sem usuário', async () => {
  assert.equal(await buscarSessao(`auth|${randomUUID()}`), null);
  assert.equal(await buscarSessao('   '), null);
});

test('criarEmpresa cria loja, perfis padrão e o dono, e a sessão já funciona', async () => {
  const authId = `auth|${randomUUID()}`;
  const criada = await criarEmpresa({
    empresa: 'Loja Nova (teste web)', loja: 'Centro', usuario: 'Dani', email: 'dani@exemplo.com.br', authId,
    aceite: { versao: '2026-12-04', aceitoEm: '2026-12-01T10:00:00.000Z', ip: '200.1.2.3', navegador: 'Mozilla/5.0' },
  });
  const s = await buscarSessao(authId);
  assert.ok(s);
  assert.equal(s.empresaId, criada.empresaId);
  assert.equal(s.usuarioId, criada.usuarioId);
  assert.equal(s.perfilNome, 'Dono');
  const ctx = { empresaId: criada.empresaId, usuarioId: criada.usuarioId };
  const perfis = await comEmpresa(ctx, (tx) => tx<{ nome: string }[]>`select nome from perfil order by nome`);
  assert.deepEqual(perfis.map((p) => p.nome), ['Dono', 'Gerente', 'Técnico', 'Vendedor']);
  const lojas = await comEmpresa(ctx, (tx) => tx<{ id: string; nome: string }[]>`select id, nome from loja`);
  assert.deepEqual([...lojas].map((l) => ({ ...l })), [{ id: criada.lojaId, nome: 'Centro' }]);
  // aceite dos dois documentos, do dono, com a hora do aceite (não a da gravação)
  const aceites = await comEmpresa(ctx, (tx) => tx<{ documento: string; versao: string; origem: string; usuario_id: string; aceito_em: Date; ip: string }[]>`
    select documento, versao, origem, usuario_id, aceito_em, ip from aceite_termos order by documento`);
  assert.deepEqual(aceites.map((a) => [a.documento, a.versao, a.origem, a.usuario_id, a.aceito_em.toISOString(), a.ip]), [
    ['privacidade', '2026-12-04', 'cadastro', criada.usuarioId, '2026-12-01T10:00:00.000Z', '200.1.2.3'],
    ['termos', '2026-12-04', 'cadastro', criada.usuarioId, '2026-12-01T10:00:00.000Z', '200.1.2.3'],
  ]);
});

test('criarEmpresa com aceite inválido não cria a empresa (mesma transação)', async () => {
  const authId = `auth|${randomUUID()}`;
  await assert.rejects(criarEmpresa({
    empresa: 'Sem aceite (teste web)', loja: 'Loja 1', usuario: 'Gil', email: 'gil@exemplo.com.br', authId,
    aceite: { versao: 'v1', aceitoEm: new Date().toISOString(), ip: null, navegador: null },
  }));
  assert.equal(await buscarSessao(authId), null);
});

test('criarEmpresa com o mesmo login duas vezes falha sem criar a segunda', async () => {
  const authId = `auth|${randomUUID()}`;
  await criarEmpresa({ empresa: 'Primeira (teste web)', loja: 'Loja 1', usuario: 'Eva', email: 'eva@exemplo.com.br', authId, aceite: ACEITE_TESTE });
  await assert.rejects(
    criarEmpresa({ empresa: 'Segunda (teste web)', loja: 'Loja 1', usuario: 'Eva', email: 'eva@exemplo.com.br', authId, aceite: ACEITE_TESTE }),
    ErroBancoInesperado,
  );
  assert.equal((await buscarSessao(authId))?.empresaNome, 'Primeira (teste web)');
});

test('registra erro do navegador sem conseguir ler os registros', async () => {
  await registrarErroCliente({ rota: '/entrar', mensagem: 'teste de erro', pilha: null, digest: null, navegador: 'Edg/131', idioma: 'pt-BR' });
  await assert.rejects(sql`select count(*) from erro_cliente`, /permission denied/);
});

test('assinatura: loja nova em teste; liga o cliente da Stripe e aplica o aviso só da loja dele', async () => {
  const [inicio] = await comEmpresa(a, (tx) => tx<{ situacao: string; stripe_cliente: string | null }[]>`select situacao, stripe_cliente from assinatura`);
  assert.deepEqual(inicio, { situacao: 'em_teste', stripe_cliente: null });
  const cliente = `cus_web${randomUUID().replaceAll('-', '')}`;
  await comEmpresa(a, (tx) => tx`select ligar_cliente_stripe(${cliente})`);
  const evento = { eventoId: `evt_${randomUUID().replaceAll('-', '')}`, tipo: 'customer.subscription.created', lidaEm: new Date(),
    cliente, assinatura: `sub_${randomUUID().replaceAll('-', '')}`, situacao: 'ativa', testeAte: null, preco: 5990 };
  assert.equal(await registrarEventoStripe(evento), 'aplicado');
  assert.equal(await registrarEventoStripe(evento), 'repetido');
  // leitura mais velha que a última aplicada não volta a situação
  assert.equal(await registrarEventoStripe({ ...evento, eventoId: `${evento.eventoId}x`, lidaEm: new Date(Date.now() - 60_000), situacao: 'atrasada' }), 'antigo');
  assert.equal(await registrarEventoStripe({ ...evento, eventoId: `${evento.eventoId}y`, cliente: 'cus_desconhecido' }), 'desconhecido');
  const [depois] = await comEmpresa(a, (tx) => tx<{ situacao: string; preco: string }[]>`select situacao, preco::text from assinatura`);
  assert.deepEqual(depois, { situacao: 'ativa', preco: '5990' });
  const [daB] = await comEmpresa(b, (tx) => tx<{ situacao: string }[]>`select situacao from assinatura`);
  assert.equal(daB?.situacao, 'em_teste');
  // a aplicação não grava direto
  await assert.rejects(comEmpresa(a, (tx) => tx`update assinatura set situacao = 'cortesia'`), ErroBancoInesperado);
});
