// Integração: A2 · marcadores do aparelho, resultado da venda na ficha e atalhos
// "Nova venda com este aparelho" / "Abrir OS de garantia", como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { digitoLuhn, ErroDominio } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { consultarEstoque } from '../estoque/consulta.ts';
import { lerFiltros } from '../estoque/filtros.ts';
import { criarMaquininha } from '../maquininhas/dados.ts';
import { inicioOsDoAparelho } from '../os/dados.ts';
import { criarClienteRapido, finalizarVenda } from '../vendas/dados.ts';
import { prepararVenda } from '../vendas/espera.ts';
import type { Carrinho } from '../vendas/regras.ts';
import { lerFicha, marcadoresDaLoja, mudarMarcador } from './ficha.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco;
let aparelho: string;
let maq: string;
const imei = digitoLuhn('35111122223333');
const codigo = `35111122223333${imei}`;
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}

before(async () => {
  ctx = await empresa('Marcadores (teste web)');
  outra = await empresa('Marcadores outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: ctx.lojaId, tipo: 'ajuste', data: '2026-11-20', custos_extras: 0, total: 220000, status_inicial: 'disponivel',
      itens: [{ modelo_id: 'iphone-13-128-estelar', imei1: codigo, condicao: 'seminovo', custo: 220000, custo_extra: 0, preco: 300000 }],
    } as never)}) as r`;
    const [i] = await tx<{ id: string }[]>`select id from item_serializado where entrada_id = ${r!.r.entrada_id}`;
    aparelho = i!.id;
    maq = await criarMaquininha(tx, { nome: 'Azul', debitoBps: 199, creditoBps: [349, 499, 549], prazoDebitoDias: 1, prazoCreditoDias: 30 }, q());
  });
});
after(async () => { await sql.end(); });

test('marcadores: inclui sem repetir, tira, sugere e busca no estoque', async () => {
  await acesso.comEmpresa(ctx, (tx) => mudarMarcador(tx, aparelho, 'incluir', '  Bateria trocada ', q()));
  await acesso.comEmpresa(ctx, (tx) => mudarMarcador(tx, aparelho, 'incluir', 'bateria TROCADA', q()));
  await acesso.comEmpresa(ctx, (tx) => mudarMarcador(tx, aparelho, 'incluir', 'Vitrine', q()));
  let f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, aparelho, true));
  assert.deepEqual(f?.marcadores, ['Bateria trocada', 'Vitrine']);
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => marcadoresDaLoja(tx)), ['Bateria trocada', 'Vitrine']);
  const achados = await acesso.comEmpresa(ctx, (tx) => consultarEstoque(tx, lerFiltros({ busca: 'vitrine' }), true));
  assert.deepEqual(achados.itens.map((i) => i.id), [aparelho]);
  assert.deepEqual(achados.itens[0]?.marcadores, ['Bateria trocada', 'Vitrine']);
  assert.equal(achados.resumo.markupMedioBps, 3636, 'markup = (3.000 - 2.200) / 2.200');

  await acesso.comEmpresa(ctx, (tx) => mudarMarcador(tx, aparelho, 'tirar', 'VITRINE', q()));
  f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, aparelho, true));
  assert.deepEqual(f?.marcadores, ['Bateria trocada']);
  const [a] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from auditoria where acao = 'marcador' and entidade_id = ${aparelho}`);
  assert.equal(a?.n, 3, 'cada mudança de verdade entra na auditoria (a repetida não)');

  await assert.rejects(acesso.comEmpresa(ctx, (tx) => mudarMarcador(tx, aparelho, 'incluir', '', q())), ErroDominio);
  await assert.rejects(
    acesso.comEmpresa(outra, (tx) => mudarMarcador(tx, aparelho, 'incluir', 'X', { empresaId: outra.empresaId, usuarioId: outra.usuarioId })),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'APARELHO_NAO_ENCONTRADO',
  );
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => marcadoresDaLoja(tx)), []);
});

test('"Nova venda com este aparelho" e "Vender para este cliente" abrem a venda preenchida', async () => {
  const cliente = await acesso.comEmpresa(ctx, (tx) => criarClienteRapido(tx, { nome: 'Rita Lima', whatsapp: '(11) 97777-1234', origem: 'Indicação' }, q()));
  const p = await acesso.comEmpresa(ctx, (tx) => prepararVenda(tx, { aparelho, cliente: cliente.id }, true));
  assert.equal(p?.id, '', 'não é espera guardada');
  assert.deepEqual(p?.estado.linhas.map((l) => [l.tipo, l.id]), [['aparelho', aparelho]]);
  assert.equal(p?.itens[0]?.custo, 220000);
  assert.equal(p?.estado.cliente?.nome, 'Rita Lima');
  assert.equal(p?.indisponiveis, 0);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => prepararVenda(tx, {}, true)), null);
  const daOutra = await acesso.comEmpresa(outra, (tx) => prepararVenda(tx, { aparelho, cliente: cliente.id }, true));
  assert.deepEqual([daOutra?.itens.length, daOutra?.estado.cliente, daOutra?.indisponiveis], [0, null, 1], 'outra loja não vê aparelho nem cliente');
});

test('ficha do aparelho vendido: valor, custo, taxa da maquininha e OS de garantia com o cliente', async () => {
  const cliente = await acesso.comEmpresa(ctx, (tx) => criarClienteRapido(tx, { nome: 'Rita Lima', whatsapp: '11977771234', origem: '' }, q()));
  await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 0, q()));
  const carrinho = {
    linhas: [{ tipo: 'aparelho', id: aparelho, quantidade: 1, preco: 300000 }], desconto: null,
    pagamentos: [{ forma: 'credito', valor: 300000, maquininhaId: maq, parcelas: 1 }], trocas: [],
    clienteId: cliente.id, cpfCliente: null, observacao: '',
  } as unknown as Carrinho;
  const r = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho, { editarPreco: true, descontoAcimaDoLimite: false }));

  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, aparelho, true));
  assert.equal(f?.status, 'vendido');
  assert.equal(f?.venda?.id, r.vendaId);
  assert.equal(f?.venda?.cliente?.nome, 'Rita Lima');
  assert.deepEqual([f?.venda?.valor, f?.venda?.custo, f?.venda?.taxa], [300000, 220000, 10470]);
  assert.ok(f?.historico.some((h) => h.oQue.startsWith('Venda VD') && h.oQue.includes('Rita Lima')));
  const semCusto = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, aparelho, false));
  assert.deepEqual([semCusto?.venda?.custo, semCusto?.venda?.taxa], [null, null]);

  const os = await acesso.comEmpresa(ctx, (tx) => inicioOsDoAparelho(tx, aparelho));
  assert.deepEqual([os?.codigo, os?.cliente?.nome], [codigo, 'Rita Lima']);
  assert.ok(os?.aparelho.startsWith('iPhone 13'));
  assert.equal(await acesso.comEmpresa(outra, (tx) => inicioOsDoAparelho(tx, aparelho)), null);

  const vendido = await acesso.comEmpresa(ctx, (tx) => prepararVenda(tx, { aparelho }, true));
  assert.equal(vendido?.indisponiveis, 1, 'aparelho vendido não entra numa venda nova');
});
