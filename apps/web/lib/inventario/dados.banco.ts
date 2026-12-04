// Integração: inventário de ponta a ponta no banco, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { digitoLuhn, ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { montarEntrada } from '../entrada/formulario.ts';
import { opcoesDaEntrada, salvarEntrada } from '../entrada/salvar.ts';
import { criarProduto, lerProduto } from '../produtos/dados.ts';
import {
  abrirInventario, cancelarInventario, concluirInventario, desfazerLeitura, inventarioAberto, leiturasRecentes,
  registrarLeitura, resumoInventario,
} from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const imei = (b: string) => b + digitoLuhn(b);
const A = imei('35100000000001');
const B = imei('35100000000002');
const C = imei('35100000000003'); // em conserto: fora da loja, não falta
let capinha: string;

before(async () => {
  const c = await acesso.criarEmpresa({ empresa: 'Inventário (teste web)', loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  ctx = { empresaId: c.empresaId, usuarioId: c.usuarioId };
  const m = montarEntrada({
    tipo: 'ajuste', fornecedorId: '', fornecedorNovo: '', data: '2026-11-20', moeda: 'BRL', cotacao: '', custosExtras: '', margem: '',
    statusInicial: 'disponivel', pagamento: 'agora', vencimento: '', observacao: '',
    itens: [A, B, C].map((i) => ({ modeloId: 'iphone-13-128-estelar', imei: i, serial: '', condicao: 'seminovo', bateria: '', custo: '100,00', preco: '' })),
  }, '2026-11-26');
  assert.ok(m.ok);
  if (!m.ok) return;
  await acesso.comEmpresa(ctx, async (tx) => salvarEntrada(tx, m.entrada, (await opcoesDaEntrada(tx)).lojaId, ctx.empresaId));
  await acesso.comEmpresa(ctx, (tx) => tx`update item_serializado set status = 'em_conserto' where imei1 = ${C}`);
  capinha = await acesso.comEmpresa(ctx, (tx) => criarProduto(tx,
    { nome: 'Capinha', categoria: 'acessorio', codigoBarras: 'CAP-1', preco: 1000, estoqueMinimo: 0 }, { quantidade: 10, custo: 300 }, q()));
  await acesso.comEmpresa(ctx, (tx) => criarProduto(tx,
    { nome: 'Película', categoria: 'acessorio', codigoBarras: 'PEL-1', preco: 1000, estoqueMinimo: 0 }, { quantidade: 4, custo: 100 }, q()));
});
after(async () => { await sql.end(); });

test('abre um só inventário por loja', async () => {
  const id1 = await acesso.comEmpresa(ctx, (tx) => abrirInventario(tx, q()));
  const id2 = await acesso.comEmpresa(ctx, (tx) => abrirInventario(tx, q()));
  assert.equal(id1, id2);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => inventarioAberto(tx)))?.id, id1);
});

test('bipar: conferido, repetido, produto com quantidade, não encontrado e desfazer', async () => {
  const inv = (await acesso.comEmpresa(ctx, (tx) => inventarioAberto(tx)))?.id ?? '';
  const ler = (t: string, n = 1) => acesso.comEmpresa(ctx, (tx) => registrarLeitura(tx, inv, t, n, q()));
  assert.deepEqual(await ler(`${A.slice(0, 2)} ${A.slice(2, 8)} ${A.slice(8, 14)} ${A.slice(14)}`), { tipo: 'aparelho', situacao: 'conferido', nome: 'iPhone 13 128 GB Estelar', status: 'Disponível' });
  assert.equal(((await ler(A)) as { situacao: string }).situacao, 'repetido');
  assert.deepEqual(await ler('cap-1', 5), { tipo: 'produto', nome: 'Capinha', contado: 5 });
  assert.deepEqual(await ler('CAP-1', 2), { tipo: 'produto', nome: 'Capinha', contado: 7 });
  assert.deepEqual(await ler('ZZZ-999'), { tipo: 'nao_encontrado', codigo: 'ZZZ-999' });
  const { total, recentes, ultimaEm } = await acesso.comEmpresa(ctx, (tx) => leiturasRecentes(tx, inv));
  assert.equal(total, 4);
  assert.ok(ultimaEm instanceof Date);
  await acesso.comEmpresa(ctx, (tx) => desfazerLeitura(tx, inv, recentes[0]?.id ?? 0));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => leiturasRecentes(tx, inv))).total, 3);
  await assert.rejects(ler('<x>'), (e: unknown) => e instanceof ErroDominio && e.codigo === 'LEITURA_INVALIDA');
});

test('resumo e conclusão: ajusta produto contado, zera o não contado e dá baixa no faltante', async () => {
  const inv = (await acesso.comEmpresa(ctx, (tx) => inventarioAberto(tx)))?.id ?? '';
  const r = await acesso.comEmpresa(ctx, (tx) => resumoInventario(tx, inv));
  assert.equal(r.aparelhosEsperados, 2);
  assert.equal(r.aparelhosConferidos, 1);
  assert.deepEqual(r.aparelhosFaltando.map((a) => a.codigo), [B]);
  assert.deepEqual(r.aparelhosForaDaLoja?.map((a) => [a.codigo, a.status]), [[C, 'Em conserto']]);
  assert.deepEqual(r.aparelhosEncontrados?.map((a) => a.codigo), [A]);
  assert.deepEqual(r.produtos.map((p) => [p.nome, p.saldo, p.contado, p.diferenca]), [['Capinha', 10, 7, -3]]);
  assert.deepEqual(r.produtosNaoContados.map((p) => p.nome), ['Película']);

  await acesso.comEmpresa(ctx, (tx) => concluirInventario(tx, inv, { ajustarProdutos: true, zerarNaoContados: true, baixarFaltantes: true }, q()));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => lerProduto(tx, capinha, true)))?.saldo, 7);
  const [b] = await acesso.comEmpresa(ctx, (tx) => tx<{ status: string; motivo: string }[]>`
    select status, motivo_baixa as motivo from item_serializado where imei1 = ${B}`);
  assert.equal(b?.status, 'baixado');
  assert.match(b?.motivo ?? '', /^Balanço: Inventário de /);
  const [c] = await acesso.comEmpresa(ctx, (tx) => tx<{ status: string }[]>`select status from item_serializado where imei1 = ${C}`);
  assert.equal(c?.status, 'em_conserto');
  const [pel] = await acesso.comEmpresa(ctx, (tx) => tx<{ q: number }[]>`
    select s.quantidade as q from produto_saldo s join produto p on p.id = s.produto_id where p.nome = 'Película'`);
  assert.equal(pel?.q, 0);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => inventarioAberto(tx)), null);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => registrarLeitura(tx, inv, A, 1, q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'INVENTARIO_FECHADO');
});

test('concluir sem as opções só registra o resultado; cancelar fecha sem mexer no estoque', async () => {
  const inv = await acesso.comEmpresa(ctx, (tx) => abrirInventario(tx, q()));
  await acesso.comEmpresa(ctx, (tx) => registrarLeitura(tx, inv, 'CAP-1', 1, q()));
  await acesso.comEmpresa(ctx, (tx) => concluirInventario(tx, inv, { ajustarProdutos: false, zerarNaoContados: false, baixarFaltantes: false }, q()));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => lerProduto(tx, capinha, true)))?.saldo, 7);
  const outro = await acesso.comEmpresa(ctx, (tx) => abrirInventario(tx, q()));
  await acesso.comEmpresa(ctx, (tx) => cancelarInventario(tx, outro, q()));
  assert.equal(await acesso.comEmpresa(ctx, (tx) => inventarioAberto(tx)), null);
});
