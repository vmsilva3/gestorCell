// Integração: OS como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, lerChecklistOs } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarClienteRapido } from '../vendas/dados.ts';
import { abrirOs, abrirOsComOrcamento, aparelhoPorCodigo, atualizarOs, cancelarOs, listarOs, lerOs, resumoAssistencia, senhaCifradaDaOs, tecnicosDaLoja, tokenDaOs } from './dados.ts';
import { lerOrcamento } from './orcamento.ts';
import type { NovaOs } from './regras.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco;
let cliente: string;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const nova = (o: Partial<NovaOs>): NovaOs => ({
  tipo: 'nova', osOrigemNumero: null, clienteId: cliente, itemId: null, modeloId: null, aparelho: 'iPhone 11 64 GB Preto',
  imei: '356938035643809', serial: null, defeitos: ['Tela quebrada'], relato: null, checklist: lerChecklistOs({ liga: 'ok' }),
  senha: { tipo: 'nenhuma', valor: null }, acessorios: null, risco: null, previsao: null, tecnicoId: null, orcamento: [], ...o,
});

before(async () => {
  ctx = await empresa('OS (teste web)');
  outra = await empresa('OS outra (teste web)');
  cliente = (await acesso.comEmpresa(ctx, (tx) => criarClienteRapido(tx, { nome: 'Maria OS', whatsapp: '11955554444', origem: '' }, q()))).id;
});
after(async () => { await sql.end(); });

test('abre OS numerada, com senha cifrada que só volta pela auditoria; histórico começa no orçamento', async () => {
  const a = await acesso.comEmpresa(ctx, (tx) => abrirOs(tx, nova({ senha: { tipo: 'senha', valor: '1234' } }), 'v1.aaa.bbb.ccc', q()));
  assert.equal(a.numero, 1);
  const os = await acesso.comEmpresa(ctx, (tx) => lerOs(tx, a.id));
  assert.equal(os!.senhaTipo, 'senha');
  assert.equal(os!.status, 'orcamento');
  assert.equal(os!.historico[0]!.para, 'orcamento');
  assert.ok(!JSON.stringify(os).includes('v1.aaa'));
  assert.equal(await acesso.comEmpresa(ctx, (tx) => senhaCifradaDaOs(tx, a.id, q())), 'v1.aaa.bbb.ccc');
  const aud = await acesso.comEmpresa(ctx, (tx) => tx`select 1 from auditoria where acao = 'ver_senha' and entidade_id = ${a.id}`);
  assert.equal(aud.length, 1);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => listarOs(tx, 'abertas'))).length, 1);
  assert.equal(await acesso.comEmpresa(outra, (tx) => lerOs(tx, a.id)), null);
  assert.deepEqual((await acesso.comEmpresa(ctx, (tx) => tecnicosDaLoja(tx))).map((t) => t.nome), ['Dono']);
});

test('aparelho pelo IMEI traz as OS anteriores; garantia exige a OS de origem desta loja', async () => {
  const conhecido = await acesso.comEmpresa(ctx, (tx) => aparelhoPorCodigo(tx, '35 693803 564380 9'));
  assert.equal(conhecido!.aparelho, 'iPhone 11 64 GB Preto');
  assert.equal(conhecido!.osAnteriores[0]!.numero, 1);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => abrirOs(tx, nova({ tipo: 'garantia', osOrigemNumero: 99 }), null, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'OS_ORIGEM_NAO_ENCONTRADA');
  const g = await acesso.comEmpresa(ctx, (tx) => abrirOs(tx, nova({ tipo: 'garantia', osOrigemNumero: 1 }), null, q()));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => lerOs(tx, g.id)))!.origemNumero, 1);
});

test('link do cliente: token criado uma vez, abre sem login e sem senha', async () => {
  const [o] = await acesso.comEmpresa(ctx, (tx) => tx<{ id: string }[]>`select id from os where numero = 1`);
  const token = await acesso.comEmpresa(ctx, (tx) => tokenDaOs(tx, o!.id));
  assert.equal(await acesso.comEmpresa(ctx, (tx) => tokenDaOs(tx, o!.id)), token);
  const pub = await acesso.lerOsPublica(token);
  assert.equal(pub!.numero, 1);
  assert.equal(pub!.tem_senha, true);
  assert.ok(!JSON.stringify(pub).includes('v1.aaa'));
  assert.equal(await acesso.lerOsPublica(token.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))), null);
});

test('quadro: move pelas transições com nota, anota, troca técnico e previsão (vai para o histórico)', async () => {
  const { mudarStatusOs, anotarOs, atualizarOs } = await import('./dados.ts');
  const a = await acesso.comEmpresa(ctx, (tx) => abrirOs(tx, nova({ imei: null }), null, q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => mudarStatusOs(tx, a.id, 'pronto', '')),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'OS_TRANSICAO_INVALIDA');
  await acesso.comEmpresa(ctx, (tx) => mudarStatusOs(tx, a.id, 'em_reparo', 'Cliente aprovou no balcão'));
  await acesso.comEmpresa(ctx, (tx) => anotarOs(tx, a.id, 'Peça encomendada', q()));
  await acesso.comEmpresa(ctx, (tx) => atualizarOs(tx, a.id, { tecnicoId: ctx.usuarioId, previsao: '2026-12-10' }, q()));
  const os = await acesso.comEmpresa(ctx, (tx) => lerOs(tx, a.id));
  assert.equal(os!.status, 'em_reparo');
  assert.equal(os!.tecnico, 'Dono');
  assert.deepEqual(os!.historico.map((h) => [h.para, h.nota]), [
    ['orcamento', null], ['em_reparo', 'Cliente aprovou no balcão'], [null, 'Peça encomendada'], [null, 'Técnico: Dono · Previsão: 10/12/2026'],
  ]);
  await assert.rejects(acesso.comEmpresa(outra, (tx) => mudarStatusOs(tx, a.id, 'pronto', '')),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'OS_NAO_ENCONTRADA');
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => anotarOs(tx, a.id, '  ', q())), (e: unknown) => e instanceof ErroDominio && e.codigo === 'NOTA_VAZIA');
});

test('cancelar OS: motivo obrigatório, sai das abertas, fica no histórico e não muda mais; outra loja não cancela', async () => {
  const a = await acesso.comEmpresa(ctx, (tx) => abrirOs(tx, nova({ imei: null, aparelho: 'Galaxy A54' }), null, q()));
  const abertasAntes = (await acesso.comEmpresa(ctx, (tx) => listarOs(tx, 'abertas'))).length;
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => cancelarOs(tx, a.id, '   ')),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'MOTIVO_OBRIGATORIO');
  await assert.rejects(acesso.comEmpresa(outra, (tx) => cancelarOs(tx, a.id, 'engano')),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'OS_NAO_ENCONTRADA');
  await acesso.comEmpresa(ctx, (tx) => cancelarOs(tx, a.id, ' Aberta  em duplicidade '));
  const os = await acesso.comEmpresa(ctx, (tx) => lerOs(tx, a.id));
  assert.equal(os!.status, 'cancelada');
  assert.deepEqual([os!.historico.at(-1)!.para, os!.historico.at(-1)!.nota], ['cancelada', 'Cancelada · Aberta em duplicidade']);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => listarOs(tx, 'abertas'))).length, abertasAntes - 1);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => atualizarOs(tx, a.id, { tecnicoId: null, previsao: '2030-01-01' }, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'OS_CANCELADA');
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => cancelarOs(tx, a.id, 'de novo')),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'OS_CANCELADA');
});

test('nova OS com o passo Orçamento: itens e envio na mesma transação; quadro e números do topo', async () => {
  const antes = await acesso.comEmpresa(ctx, (tx) => resumoAssistencia(tx, '2030-01-15', true));
  const a = await acesso.comEmpresa(ctx, (tx) => abrirOsComOrcamento(tx, nova({
    previsao: '2030-01-15',
    orcamento: [
      { tipo: 'servico', servicoId: null, descricao: 'Troca de bateria', item: { tipo: 'servico', quantidade: 1, precoUnitario: 12000 } },
      { tipo: 'servico', servicoId: null, descricao: 'Limpeza', item: { tipo: 'servico', quantidade: 2, precoUnitario: 1500 } },
    ],
  }), null, q()));
  const os = await acesso.comEmpresa(ctx, (tx) => lerOs(tx, a.id));
  assert.equal(os!.status, 'aguardando_aprovacao');
  const orc = await acesso.comEmpresa(ctx, (tx) => lerOrcamento(tx, a.id));
  assert.equal(orc!.total, 15000);
  assert.equal(orc!.totalEnviado, 15000);
  assert.equal(orc!.situacao, 'enviado');

  const lista = await acesso.comEmpresa(ctx, (tx) => listarOs(tx, 'abertas'));
  const card = lista.find((o) => o.id === a.id)!;
  assert.equal(card.previsaoIso, '2030-01-15');
  assert.match(card.desde, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(card.defeito, 'Tela quebrada');

  const depois = await acesso.comEmpresa(ctx, (tx) => resumoAssistencia(tx, '2030-01-15', true));
  assert.equal(depois.abertas, antes.abertas + 1);
  assert.equal(depois.aguardandoAprovacao, antes.aguardandoAprovacao + 1);
  assert.equal(depois.entregasHoje, antes.entregasHoje + 1);
  assert.equal(depois.faturadoMes, 0);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => resumoAssistencia(tx, '2030-01-15', false))).faturadoMes, null);
  assert.equal((await acesso.comEmpresa(outra, (tx) => resumoAssistencia(tx, '2030-01-15', true))).abertas, 0);

  // item inválido desfaz tudo: nem a OS fica
  const total = (await acesso.comEmpresa(ctx, (tx) => listarOs(tx, 'todas'))).length;
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => abrirOsComOrcamento(tx, nova({
    orcamento: [{ tipo: 'peca', produtoId: randomUUID(), item: { tipo: 'peca', quantidade: 1, precoUnitario: 100 } }],
  }), null, q())), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PRODUTO_NAO_ENCONTRADO');
  assert.equal((await acesso.comEmpresa(ctx, (tx) => listarOs(tx, 'todas'))).length, total);
});
