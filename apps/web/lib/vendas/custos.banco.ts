// Integração: custos da venda (brinde, frete) como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio, hojeNoFuso, type CustoVenda } from '@gestorcell/core';
import { abrirCaixa } from '../caixa/dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { dadosDre } from '../financeiro/resultado.ts';
import { criarProduto } from '../produtos/dados.ts';
import { adicionarCusto, contasParaCusto, removerCusto } from './custos.ts';
import { cancelarVenda, finalizarVenda, lerVenda } from './dados.ts';
import { guardarEspera, lerEstadoPdv, retomarEspera } from './espera.ts';
import { enviarVendaGuardada } from './guardada.ts';
import type { Carrinho } from './regras.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
const hoje = hojeNoFuso();
let ctx: ContextoBanco;
let produto: string;
let outro: string;
const dono = { editarPreco: true, descontoAcimaDoLimite: true, verLucro: true, lancarContas: true };
const vendedor = { editarPreco: false, descontoAcimaDoLimite: false, verLucro: false, lancarContas: false };
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
const frete: CustoVenda = { tipo: 'frete', descricao: 'Entrega', valor: 1000, conta: 'criar', lancamentoId: null };
const carrinho = (custos: CustoVenda[]): Carrinho => ({
  linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 5000 }], desconto: null, pagamentos: [{ forma: 'pix', valor: 5000 }],
  trocas: [], clienteId: null, cpfCliente: null, observacao: '', custos,
});
const despesas = async () => acesso.comEmpresa(ctx, async (tx) => {
  const d = await dadosDre(tx, hoje, hoje);
  return { custo: d.custo, despesas: d.despesas.reduce((a, x) => a + x.valor, 0) };
});

before(async () => {
  const c = await acesso.criarEmpresa({ empresa: 'Custos (teste web)', loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  ctx = { empresaId: c.empresaId, usuarioId: c.usuarioId };
  await acesso.comEmpresa(ctx, async (tx) => {
    const q = { empresaId: c.empresaId, usuarioId: c.usuarioId };
    produto = await criarProduto(tx, { nome: 'Capinha', categoria: 'acessorio', codigoBarras: null, preco: 5000, estoqueMinimo: 0 }, { quantidade: 20, custo: 1000 }, q);
    outro = await criarProduto(tx, { nome: 'Película', categoria: 'acessorio', codigoBarras: null, preco: 2000, estoqueMinimo: 0 }, { quantidade: 5, custo: 300 }, q);
    await abrirCaixa(tx, 0, q);
  });
});
after(async () => { await sql.end(); });

test('conta ligada desconta uma vez só no mês; cancelar a venda devolve a despesa', async () => {
  const conta = await acesso.comEmpresa(ctx, async (tx) => (await tx<{ id: string }[]>`
    insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, origem) values (${ctx.empresaId}, 'pagar', 'Carregador', 3000, ${hoje}::date, 'manual') returning id`)[0]!.id);
  assert.deepEqual(await despesas(), { custo: 0, despesas: 3000 });
  const brinde: CustoVenda = { tipo: 'brinde', descricao: 'Carregador', valor: 2000, conta: 'ligar', lancamentoId: conta };
  const v = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho([brinde, frete]), dono));
  // 1.000 da capinha + 2.000 do brinde + 1.000 do frete; da conta de 3.000 sobra 1.000 como despesa
  assert.deepEqual(await despesas(), { custo: 4000, despesas: 1000 });
  const livres = await acesso.comEmpresa(ctx, (tx) => contasParaCusto(tx, hoje));
  assert.deepEqual(livres.map((c) => [c.descricao, c.livre]), [['Carregador', 1000]]);
  const lida = await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, v.vendaId, true));
  assert.equal(lida!.total, 5000);
  assert.deepEqual(lida!.custos!.map((c) => [c.tipo, c.descricao, c.valor, c.temConta, c.quem]).sort(), [['brinde', 'Carregador', 2000, true, 'Dono'], ['frete', 'Entrega', 1000, true, 'Dono']]);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, v.vendaId, false)))!.custos, null);

  // na ficha: põe mais um sem conta, tira o brinde
  await acesso.comEmpresa(ctx, (tx) => adicionarCusto(tx, v.vendaId, { ...frete, tipo: 'outro', descricao: 'Embalagem', valor: 500, conta: 'nenhuma' }, hoje));
  await acesso.comEmpresa(ctx, (tx) => removerCusto(tx, v.vendaId, lida!.custos!.find((c) => c.tipo === 'brinde')!.id));
  assert.deepEqual(await despesas(), { custo: 2500, despesas: 3000 });
  assert.equal((await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, v.vendaId, true)))!.custos!.filter((c) => c.removido).length, 1);

  await acesso.comEmpresa(ctx, (tx) => cancelarVenda(tx, v.vendaId, 'Cliente desistiu'));
  assert.deepEqual(await despesas(), { custo: 0, despesas: 4000 });
});

test('sem ver o lucro não lança custo; sem lançar contas só vale "Sem conta"', async () => {
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho([frete]), vendedor)), erro('CUSTO_SEM_PERMISSAO'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho([frete]), { ...dono, lancarContas: false })), erro('CUSTO_SEM_PERMISSAO'));
  await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho([{ ...frete, conta: 'nenhuma' }]), { ...dono, lancarContas: false }));
});

test('venda em espera guarda os custos: quem não vê o lucro não os recebe, mas eles vão para a venda', async () => {
  const estado = lerEstadoPdv({ linhas: [{ tipo: 'produto', id: produto, quantidade: 1, precoTexto: '50,00' }], custos: [{ ...frete, conta: 'nenhuma' }] });
  const id = await acesso.comEmpresa(ctx, (tx) => guardarEspera(tx, estado, 5000, { empresaId: ctx.empresaId, usuarioId: ctx.usuarioId! }));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => retomarEspera(tx, id, true)))!.estado.custos!.length, 1);
  assert.equal((await acesso.comEmpresa(ctx, (tx) => retomarEspera(tx, id, false)))!.estado.custos, undefined);
  const v = await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho([]), vendedor, id));
  assert.deepEqual((await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, v.vendaId, true)))!.custos!.map((c) => c.descricao), ['Entrega']);
});

test('envio repetido com a mesma chave não lança o custo de novo; brinde do estoque sai por zero', async () => {
  const chave = randomUUID();
  const envio = { chave, vendidaEm: null, caixaId: null };
  // película cobrada e capinha do estoque de brinde
  const c = { ...carrinho([frete]), linhas: [{ tipo: 'produto' as const, id: outro, quantidade: 1, preco: 2000 }, { tipo: 'produto' as const, id: produto, quantidade: 1, preco: 0 }], pagamentos: [{ forma: 'pix' as const, valor: 2000 }] };
  const a = await acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, c, dono, envio));
  const b = await acesso.comEmpresa(ctx, (tx) => enviarVendaGuardada(tx, c, dono, envio));
  assert.deepEqual([b.vendaId, b.repetida], [a.vendaId, true]);
  const v = await acesso.comEmpresa(ctx, (tx) => lerVenda(tx, a.vendaId, true));
  assert.deepEqual([v!.custos!.length, v!.custo, v!.total, v!.itens.map((i) => i.total)], [1, 2300, 2000, [2000, 0]]);
});
