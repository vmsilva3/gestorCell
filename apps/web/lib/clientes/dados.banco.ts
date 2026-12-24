// Integração: Clientes (pós-venda até marcar "Feito", indicação, lista) como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, hojeNoFuso } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { lerCliente, listaPosVenda, listarClientes, marcarPosVendaFeito, salvarCliente } from './dados.ts';
import { buscarClientes } from '../vendas/dados.ts';
import { lerDadosCliente } from './regras.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let cliente: string;
let venda: string;
const hoje = hojeNoFuso();
const depois = (dias: number) => new Date(Date.parse(`${hoje}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Clientes (teste web)');
  outra = await empresa('Clientes outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    cliente = await salvarCliente(tx, null, lerDadosCliente({ nome: 'Gabriela Dias', whatsapp: '(21) 90000-0107', origem: 'Orgânico' }, hoje), ctx);
    const [loja] = await tx<{ id: string }[]>`select id from loja limit 1`;
    const [prod] = await tx<{ id: string }[]>`insert into produto (empresa_id, nome, categoria, preco) values (${ctx.empresaId}, 'Capinha', 'acessorio', 5000) returning id`;
    await tx`insert into produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) values (${ctx.empresaId}, ${loja!.id}, ${prod!.id}, 'entrada', 1, 1000)`;
    const [cx] = await tx<{ id: string }[]>`insert into caixa (empresa_id, loja_id) values (${ctx.empresaId}, ${loja!.id}) returning id`;
    const [r] = await tx<{ r: { venda_id: string } }[]>`select registrar_venda(${tx.json({
      loja_id: loja!.id, caixa_id: cx!.id, cliente_id: cliente, subtotal: 5000, desconto: 0, total: 5000,
      itens: [{ produto_id: prod!.id, quantidade: 1, preco_unitario: 5000, desconto: 0, total: 5000 }],
      pagamentos: [{ forma: 'pix', valor: 5000 }],
    })}) as r`;
    venda = r!.r.venda_id;
  });
});
after(async () => { await sql.end(); });

test('pós-venda: entra no marco, fica até marcar "Feito" e volta no próximo marco', async () => {
  await acesso.comEmpresa(ctx, async (tx) => {
    assert.equal((await listaPosVenda(tx, depois(6))).length, 0);
    const no7 = await listaPosVenda(tx, depois(7));
    assert.deepEqual(no7.map((p) => [p.marco, p.dias, p.nome, p.produto, p.origem]), [[7, 7, 'Gabriela Dias', 'Capinha', 'Orgânico']]);
    assert.equal((await listaPosVenda(tx, depois(12)))[0]?.marco, 7, 'quem não foi chamado continua na lista');
    await marcarPosVendaFeito(tx, venda, 7, ctx.empresaId);
    await marcarPosVendaFeito(tx, venda, 7, ctx.empresaId); // marcar de novo não dá erro
    assert.equal((await listaPosVenda(tx, depois(12))).length, 0);
    assert.equal((await listaPosVenda(tx, depois(15)))[0]?.marco, 15);
    const [f] = await tx<{ usuario: string }[]>`select usuario_id as usuario from posvenda_feito where venda_id = ${venda} and marco = 7`;
    assert.equal(f?.usuario, ctx.usuarioId, 'grava quem marcou');
    await assert.rejects(marcarPosVendaFeito(tx, randomUUID(), 7, ctx.empresaId), ErroDominio);
  });
  await acesso.comEmpresa(outra, async (tx) => {
    assert.equal((await listaPosVenda(tx, depois(7))).length, 0, 'pós-venda não vaza para outra loja');
    await assert.rejects(marcarPosVendaFeito(tx, venda, 15, outra.empresaId), ErroDominio);
  });
});

test('busca da tela: nome, WhatsApp e CPF, com e sem pontuação, só da própria loja', async () => {
  let id = '';
  const achados = (c: ContextoBanco, busca: string) => acesso.comEmpresa(c, async (tx) => (await listarClientes(tx, busca, hoje)).map((x) => x.id));
  await acesso.comEmpresa(ctx, async (tx) => {
    id = await salvarCliente(tx, null, lerDadosCliente({ nome: 'Otávio Prado', whatsapp: '(21) 95555-4321', documento: '529.982.247-25' }, hoje), ctx);
  });
  for (const t of ['otávio', '(21) 95555-4321', '21955554321', '5555-4321', '4321', '529.982.247-25', '52998224725', '982.247']) {
    assert.deepEqual(await achados(ctx, t), [id], t);
    assert.deepEqual(await achados(outra, t), [], `${t} não aparece em outra loja`);
  }
  assert.deepEqual(await achados(ctx, '321'), [], 'menos de 4 números não procura no WhatsApp nem no CPF');
});

test('indicação: acha quem indicou pelo WhatsApp ou pelo nome e conta na ficha; a lista traz compras e origem', async () => {
  await acesso.comEmpresa(ctx, async (tx) => {
    const novo = await salvarCliente(tx, null, lerDadosCliente({ nome: 'Henrique Melo', whatsapp: '(21) 90000-0108', origem: 'Indicação' }, hoje), ctx, '(21) 90000-0107');
    const outro = await salvarCliente(tx, null, lerDadosCliente({ nome: 'Isabela Ramos', whatsapp: '(21) 90000-0109' }, hoje), ctx, 'gabriela dias');
    assert.equal((await lerCliente(tx, cliente, hoje))?.indicou, 2);
    assert.deepEqual((await lerCliente(tx, novo, hoje))?.indicadoPor, { id: cliente, nome: 'Gabriela Dias', whatsapp: '21900000107' });
    await assert.rejects(salvarCliente(tx, null, lerDadosCliente({ nome: 'Sem ninguém', whatsapp: '(21) 90000-0110' }, hoje), ctx, 'Fulano Inexistente'), /Não achamos/);
    // editar sem mandar o campo (planilha) deixa a indicação; mandar vazio tira
    await salvarCliente(tx, outro, lerDadosCliente({ nome: 'Isabela Ramos', whatsapp: '(21) 90000-0109' }, hoje), ctx);
    assert.equal((await lerCliente(tx, outro, hoje))?.indicadoPor?.id, cliente);
    await salvarCliente(tx, outro, lerDadosCliente({ nome: 'Isabela Ramos', whatsapp: '(21) 90000-0109' }, hoje), ctx, '');
    assert.equal((await lerCliente(tx, outro, hoje))?.indicadoPor, null);

    // escolhido na lista: vale o id, mesmo com outro cliente de nome igual
    const xara = await salvarCliente(tx, null, lerDadosCliente({ nome: 'Isabela Ramos', whatsapp: '(21) 90000-0111' }, hoje), ctx);
    const dadosNovo = lerDadosCliente({ nome: 'Henrique Melo', whatsapp: '(21) 90000-0108', origem: 'Indicação' }, hoje);
    await assert.rejects(salvarCliente(tx, novo, dadosNovo, ctx, 'Isabela Ramos'), /mais de um cliente/);
    await salvarCliente(tx, novo, dadosNovo, ctx, { id: xara });
    assert.equal((await lerCliente(tx, novo, hoje))?.indicadoPor?.id, xara);
    await assert.rejects(salvarCliente(tx, novo, dadosNovo, ctx, { id: novo }), /Não achamos/, 'não indica a si mesmo');
    await assert.rejects(salvarCliente(tx, novo, dadosNovo, ctx, { id: 'x' }), /Não achamos/);
    // a lista do campo deixa de fora o próprio cliente
    assert.deepEqual((await buscarClientes(tx, 'isabela', xara)).map((c) => c.id), [outro]);
    assert.equal((await buscarClientes(tx, 'isabela')).length, 2);

    const lista = await listarClientes(tx, 'Gabriela', hoje);
    assert.deepEqual(lista.map((c) => [c.nome, c.origem, c.compras, c.totalGasto, c.abertas]), [['Gabriela Dias', 'Orgânico', 1, 5000, 0]]);
  });
});
