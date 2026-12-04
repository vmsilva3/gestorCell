// Integração: Início como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hojeNoFuso, lerChecklistOs, TODAS_PERMISSOES } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { abrirOs, mudarStatusOs } from '../os/dados.ts';
import { criarProduto } from '../produtos/dados.ts';
import { finalizarVenda } from '../vendas/dados.ts';
import type { Carrinho } from '../vendas/regras.ts';
import { dispensarPasso, lerDadosInicio, lerPainel, lerPendencias } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco & { lojaId: string };
let produto: string;
let aparelho: string;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const hoje = hojeNoFuso();
/** 100 dias à frente: o aparelho de hoje já está parado e as contas, vencidas. */
const depois = new Date(Date.parse(`${hoje}T00:00:00Z`) + 100 * 86_400_000).toISOString().slice(0, 10);

before(async () => {
  ctx = await empresa('Início (teste web)');
  outra = await empresa('Início outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: ctx.lojaId, tipo: 'ajuste', data: hoje, custos_extras: 0, total: 420000, status_inicial: 'disponivel',
      itens: [
        { modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', condicao: 'seminovo', custo: 220000, custo_extra: 0, preco: 300000 },
        { modelo_id: 'iphone-13-128-estelar', imei1: '352008560000389', condicao: 'seminovo', custo: 200000, custo_extra: 0, preco: 290000 },
      ],
    } as never)}) as r`;
    const [i] = await tx<{ id: string }[]>`select id from item_serializado where entrada_id = ${r!.r.entrada_id} and imei1 = '356938035643809'`;
    aparelho = i!.id;
    produto = await criarProduto(tx, { nome: 'Bateria iPhone 14', categoria: 'peca', codigoBarras: null, preco: 5000, estoqueMinimo: 3 }, { quantidade: 4, custo: 1000 }, q());
    const [cli] = await tx<{ id: string }[]>`insert into pessoa (empresa_id, nome, whatsapp, eh_cliente) values (${ctx.empresaId}, 'Lucas Martins', '21987650105', true) returning id`;
    await tx`insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, origem) values (${ctx.empresaId}, 'pagar', 'Aluguel', 150000, ${hoje}::date, 'manual'),
             (${ctx.empresaId}, 'pagar', 'Do mês que vem', 1, ${hoje}::date + 30, 'manual')`;
    await tx`insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, parcela, parcelas)
             values (${ctx.empresaId}, 'receber', 'Crediário', ${cli!.id}, 48000, ${hoje}::date - 5, 'migracao', true, 2, 5)`;
    const os = await abrirOs(tx, {
      tipo: 'nova', osOrigemNumero: null, clienteId: cli!.id, itemId: null, modeloId: null, aparelho: 'iPhone 11', imei: null, serial: null,
      defeitos: ['Bateria'], relato: null, checklist: lerChecklistOs({ liga: 'ok' }), senha: { tipo: 'nenhuma', valor: null },
      acessorios: null, risco: null, previsao: null, tecnicoId: null, orcamento: [],
    }, null, q());
    await mudarStatusOs(tx, os.id, 'em_reparo', '');
    await mudarStatusOs(tx, os.id, 'pronto', '');
  });
});
after(async () => { await sql.end(); });

test('pendências reais da loja; outra loja não vê nada', async () => {
  const p = await acesso.comEmpresa(ctx, (tx) => lerPendencias(tx, TODAS_PERMISSOES, hoje));
  assert.deepEqual(p.contas.linhas.map((c) => [c.descricao, c.falta, c.dias]), [['Aluguel', 150000, 0]]);
  assert.deepEqual(p.cobrancas.linhas.map((c) => [c.nome, c.falta, c.dias, c.parcelas.map((x) => [x.valor, x.parcela, x.parcelas])]), [['Lucas Martins', 48000, 5, [[48000, 2, 5]]]]);
  assert.deepEqual(p.osProntas.linhas.map((o) => [o.numero, o.aparelho, o.cliente]), [[1, 'iPhone 11', 'Lucas Martins']]);
  assert.equal(p.parados, null); // entrou hoje
  assert.deepEqual(p.produtos.linhas, []); // 4 de 3
  const o = await acesso.comEmpresa(outra, (tx) => lerPendencias(tx, TODAS_PERMISSOES, depois));
  assert.deepEqual([o.contas.total, o.cobrancas.total, o.osProntas.total, o.parados, o.produtos.total], [0, 0, 0, null, 0]);
});

test('parado há mais de 30 dias: custo só para quem pode ver', async () => {
  const dono = await acesso.comEmpresa(ctx, (tx) => lerPendencias(tx, TODAS_PERMISSOES, depois));
  assert.deepEqual([dono.parados!.qtd, dono.parados!.custo, dono.parados!.dias], [2, 420000, 100]);
  assert.equal(dono.contas.total, 2);
  const vendedor = await acesso.comEmpresa(ctx, (tx) => lerPendencias(tx, ['estoque.ver'], depois));
  assert.deepEqual([vendedor.parados!.qtd, vendedor.parados!.custo], [2, null]);
  assert.deepEqual([vendedor.contas.total, vendedor.cobrancas.total, vendedor.osProntas.total], [0, 0, 0]);
});

test('vendas de hoje e mês: cada um vê só o que a permissão deixa', async () => {
  const antes = await acesso.comEmpresa(ctx, (tx) => lerPainel(tx, TODAS_PERMISSOES, hoje));
  assert.deepEqual(antes.hoje, { total: 0, qtd: 0, lucro: 0, dinheiro: null }); // caixa fechado
  await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 10000, q()));
  await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, {
    linhas: [{ tipo: 'aparelho', id: aparelho, quantidade: 1, preco: 300000 }, { tipo: 'produto', id: produto, quantidade: 2, preco: 5000 }],
    desconto: null, pagamentos: [{ forma: 'dinheiro', valor: 310000 }], trocas: [], clienteId: null, cpfCliente: null, observacao: '',
  } as Carrinho, { editarPreco: true, descontoAcimaDoLimite: false }));
  const dono = await acesso.comEmpresa(ctx, (tx) => lerPainel(tx, TODAS_PERMISSOES, hoje));
  assert.deepEqual(dono.hoje, { total: 310000, qtd: 1, lucro: 88000, dinheiro: 320000 });
  assert.equal(dono.mes!.total, 310000);
  assert.equal(dono.mes!.margemBps, 2839);
  assert.equal(dono.mes!.variacao, null);
  assert.equal(dono.mes!.dias.at(-1), 310000);
  // vê faturamento, mas não custo e lucro
  const semLucro = await acesso.comEmpresa(ctx, (tx) => lerPainel(tx, ['dados.faturamento'], hoje));
  assert.deepEqual([semLucro.hoje.total, semLucro.hoje.lucro, semLucro.hoje.dinheiro, semLucro.mes!.margemBps], [310000, null, undefined, null]);
  const vendedor = await acesso.comEmpresa(ctx, (tx) => lerPainel(tx, ['venda.ver', 'venda.criar'], hoje));
  assert.deepEqual(vendedor, { hoje: { total: null, qtd: 1, lucro: null, dinheiro: 320000 }, mes: null });
  const tecnico = await acesso.comEmpresa(ctx, (tx) => lerPainel(tx, ['os.ver'], hoje));
  assert.deepEqual(tecnico, { hoje: { total: null, qtd: null, lucro: null, dinheiro: undefined }, mes: null });
  // vendeu 2 de 4: a bateria ficou abaixo do mínimo
  const p = await acesso.comEmpresa(ctx, (tx) => lerPendencias(tx, TODAS_PERMISSOES, hoje));
  assert.deepEqual(p.produtos.linhas.map((x) => [x.nome, x.saldo, x.minimo, x.osNoMes]), [['Bateria iPhone 14', 2, 3, 0]]);
});

test('passo dispensado: marca, não repete, desfaz e fica na auditoria; outra loja não muda', async () => {
  const marcar = (chave: 'equipe' | 'maquininha', sim: boolean) => acesso.comEmpresa(ctx, (tx) => dispensarPasso(tx, chave, sim, q()));
  await marcar('equipe', true);
  await marcar('equipe', true);
  await marcar('maquininha', true);
  assert.deepEqual([...(await acesso.comEmpresa(ctx, lerDadosInicio)).dispensados].sort(), ['equipe', 'maquininha']);
  await marcar('equipe', false);
  assert.deepEqual([...(await acesso.comEmpresa(ctx, lerDadosInicio)).dispensados], ['maquininha']);
  assert.deepEqual([...(await acesso.comEmpresa(outra, lerDadosInicio)).dispensados], []);
  // "O que já vem pronto": até 4 marcas do catálogo, a com mais modelos primeiro
  const { marcas } = await acesso.comEmpresa(ctx, lerDadosInicio);
  assert.ok(Array.isArray(marcas) && marcas.length <= 4);
  const [a] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from auditoria where acao in ('dispensar_passo', 'retomar_passo')`);
  assert.equal(a!.n, 4);
});
