// Integração: checklist de entrada e margens-alvo como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { checklistPadrao, ErroDominio, itensAtivos, MARGENS_ALVO_PADRAO } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { adicionarItemChecklist, ajustarItemChecklist, checklistDaLoja, checklistsDaLoja, lerMargensAlvo, salvarMargensAlvo } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Checklist (teste web)');
  outra = await empresa('Checklist outra (teste web)');
});
after(async () => { await sql.end(); });

test('loja nova: checklists e margens do padrão', async () => {
  const c = await acesso.comEmpresa(ctx, (tx) => checklistsDaLoja(tx));
  assert.deepEqual(c.troca, checklistPadrao('troca'));
  assert.deepEqual(c.os, checklistPadrao('os'));
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => lerMargensAlvo(tx)), MARGENS_ALVO_PADRAO);
});

test('cria item próprio, torna obrigatório, desliga padrão; outra loja não vê', async () => {
  await acesso.comEmpresa(ctx, (tx) => adicionarItemChecklist(tx, 'troca', 'Caixa original', q()));
  await acesso.comEmpresa(ctx, (tx) => adicionarItemChecklist(tx, 'troca', 'Nota fiscal', q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => adicionarItemChecklist(tx, 'troca', 'caixa original', q())), erro('ITEM_REPETIDO'));
  await acesso.comEmpresa(ctx, (tx) => ajustarItemChecklist(tx, 'troca', 'p1', { ativo: true, obrigatorio: true }, q()));
  await acesso.comEmpresa(ctx, (tx) => ajustarItemChecklist(tx, 'troca', 'sinal', { ativo: false, obrigatorio: false }, q()));
  await acesso.comEmpresa(ctx, (tx) => ajustarItemChecklist(tx, 'troca', 'sinal', { ativo: true, obrigatorio: true }, q()));
  const t = await acesso.comEmpresa(ctx, (tx) => checklistDaLoja(tx, 'troca'));
  assert.deepEqual(t.slice(-2).map((i) => [i.chave, i.rotulo, i.obrigatorio]), [['p1', 'Caixa original', true], ['p2', 'Nota fiscal', false]]);
  assert.equal(t.find((i) => i.chave === 'sinal')?.obrigatorio, true);
  await acesso.comEmpresa(ctx, (tx) => ajustarItemChecklist(tx, 'troca', 'p2', { ativo: false, obrigatorio: false }, q()));
  assert.equal(itensAtivos(await acesso.comEmpresa(ctx, (tx) => checklistDaLoja(tx, 'troca'))).some((i) => i.chave === 'p2'), false);
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => checklistDaLoja(tx, 'troca')), checklistPadrao('troca'));
  const [a] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from auditoria where entidade = 'checklist_item'`);
  assert.equal(a?.n, 6);
});

test('conta desvinculada é fixa; OS não tem obrigatório; item que não existe', async () => {
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => ajustarItemChecklist(tx, 'troca', 'conta', { ativo: false, obrigatorio: false }, q())), erro('ITEM_FIXO'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => ajustarItemChecklist(tx, 'os', 'liga', { ativo: true, obrigatorio: true }, q())), erro('OS_SEM_OBRIGATORIO'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => ajustarItemChecklist(tx, 'os', 'p9', { ativo: false, obrigatorio: false }, q())), erro('ITEM_NAO_ENCONTRADO'));
});

test('margens: salva só o que mudou, com auditoria; outra loja segue no padrão', async () => {
  await acesso.comEmpresa(ctx, (tx) => salvarMargensAlvo(tx, { ...MARGENS_ALVO_PADRAO, seminovo: 3000, acessorio: 7550 }, q()));
  const m = await acesso.comEmpresa(ctx, (tx) => lerMargensAlvo(tx));
  assert.equal(m.seminovo, 3000);
  assert.equal(m.acessorio, 7550);
  assert.equal(m.lacrado, MARGENS_ALVO_PADRAO.lacrado);
  const [linhas] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from margem_alvo`);
  assert.equal(linhas?.n, 2);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => salvarMargensAlvo(tx, { ...MARGENS_ALVO_PADRAO, usado: 9500 }, q())), erro('MARGEM_INVALIDA'));
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => lerMargensAlvo(tx)), MARGENS_ALVO_PADRAO);
});
