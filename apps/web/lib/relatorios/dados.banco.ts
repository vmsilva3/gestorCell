// Integração: painel da loja (Relatórios) como o papel da aplicação.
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
import { lerPainelRelatorios } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco & { lojaId: string };

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const hoje = hojeNoFuso();
const periodo = { de: `${hoje.slice(0, 8)}01`, ate: hoje };
/** 100 dias à frente: o aparelho que sobrou já conta como parado. */
const depois = new Date(Date.parse(`${hoje}T00:00:00Z`) + 100 * 86_400_000).toISOString().slice(0, 10);

before(async () => {
  ctx = await empresa('Painel (teste web)');
  outra = await empresa('Painel outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [r] = await tx<{ r: { entrada_id: string } }[]>`select registrar_entrada(${tx.json({
      loja_id: ctx.lojaId, tipo: 'ajuste', data: hoje, custos_extras: 0, total: 420000, status_inicial: 'disponivel',
      itens: [
        { modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', condicao: 'seminovo', custo: 220000, custo_extra: 0, preco: 300000 },
        { modelo_id: 'iphone-13-128-estelar', imei1: '352008560000389', condicao: 'seminovo', custo: 200000, custo_extra: 0, preco: 290000 },
      ],
    } as never)}) as r`;
    const [i] = await tx<{ id: string }[]>`select id from item_serializado where entrada_id = ${r!.r.entrada_id} and imei1 = '356938035643809'`;
    const produto = await criarProduto(tx, { nome: 'Capinha', categoria: 'acessorio', codigoBarras: null, preco: 5000, estoqueMinimo: 0 }, { quantidade: 4, custo: 1000 }, q());
    const [cli] = await tx<{ id: string }[]>`insert into pessoa (empresa_id, nome, whatsapp, eh_cliente) values (${ctx.empresaId}, 'Lucas Martins', '21987650105', true) returning id`;
    await tx`insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, parcela, parcelas)
             values (${ctx.empresaId}, 'receber', 'Crediário', ${cli!.id}, 48000, ${hoje}::date - 5, 'migracao', true, 2, 5),
                    (${ctx.empresaId}, 'receber', 'Crediário', ${cli!.id}, 30000, ${hoje}::date + 25, 'migracao', true, 3, 5)`;
    const os = await abrirOs(tx, {
      tipo: 'nova', osOrigemNumero: null, clienteId: cli!.id, itemId: null, modeloId: null, aparelho: 'iPhone 11', imei: null, serial: null,
      defeitos: ['Bateria'], relato: null, checklist: lerChecklistOs({ liga: 'ok' }), senha: { tipo: 'nenhuma', valor: null },
      acessorios: null, risco: null, previsao: null, tecnicoId: null, orcamento: [],
    }, null, q());
    await mudarStatusOs(tx, os.id, 'em_reparo', '');
    await mudarStatusOs(tx, os.id, 'pronto', '');
    await abrirCaixa(tx, 10000, q());
    await finalizarVenda(tx, {
      linhas: [{ tipo: 'aparelho', id: i!.id, quantidade: 1, preco: 300000 }, { tipo: 'produto', id: produto, quantidade: 2, preco: 5000 }],
      desconto: null, pagamentos: [{ forma: 'pix', valor: 200000 }, { forma: 'dinheiro', valor: 110000 }], trocas: [], clienteId: null, cpfCliente: null, observacao: '',
    } as Carrinho, { editarPreco: true, descontoAcimaDoLimite: false });
  });
});
after(async () => { await sql.end(); });

test('painel do dono: vendas, margem por tipo, OS, estoque e crediário', async () => {
  const p = await acesso.comEmpresa(ctx, (tx) => lerPainelRelatorios(tx, periodo, TODAS_PERMISSOES, hoje));
  assert.deepEqual(p.vendas, {
    qtd: 1, total: 310000,
    porForma: [{ forma: 'pix', total: 200000 }, { forma: 'dinheiro', total: 110000 }],
    porVendedor: [{ nome: 'Dono', qtd: 1, total: 310000 }],
  });
  assert.deepEqual(p.margens, [
    { tipo: 'aparelho', rotulo: 'Aparelhos', total: 300000, lucro: 80000, margemBps: 2667 },
    { tipo: 'produto', rotulo: 'Produtos', total: 10000, lucro: 8000, margemBps: 8000 },
  ]);
  assert.deepEqual(p.os, { abertas: 1, prontas: 1 });
  assert.deepEqual(p.estoque, { aparelhos: 1, parados: 0 });
  assert.deepEqual(p.crediario, { aberto: 78000, vencido: 48000 });
  const adiante = await acesso.comEmpresa(ctx, (tx) => lerPainelRelatorios(tx, periodo, ['estoque.ver'], depois));
  assert.deepEqual(adiante.estoque, { aparelhos: 1, parados: 1 });
});

test('painel: cada bloco só com a permissão de ver; outra loja não vê nada', async () => {
  const semLucro = await acesso.comEmpresa(ctx, (tx) => lerPainelRelatorios(tx, periodo, ['dados.faturamento'], hoje));
  assert.equal(semLucro.vendas!.total, 310000);
  assert.deepEqual([semLucro.margens, semLucro.os, semLucro.estoque, semLucro.crediario], [null, null, null, null]);
  const tecnico = await acesso.comEmpresa(ctx, (tx) => lerPainelRelatorios(tx, periodo, ['relatorios.ver', 'os.ver'], hoje));
  assert.deepEqual(tecnico, { vendas: null, margens: null, os: { abertas: 1, prontas: 1 }, estoque: null, crediario: null });
  const o = await acesso.comEmpresa(outra, (tx) => lerPainelRelatorios(tx, periodo, TODAS_PERMISSOES, hoje));
  assert.deepEqual(o, {
    vendas: { qtd: 0, total: 0, porForma: [], porVendedor: [] }, margens: [],
    os: { abertas: 0, prontas: 0 }, estoque: { aparelhos: 0, parados: 0 }, crediario: { aberto: 0, vencido: 0 },
  });
});
