// Integração: recibo da venda e o link público.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { abrirCaixa } from '../caixa/dados.ts';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarProduto } from '../produtos/dados.ts';
import { criarClienteRapido, finalizarVenda } from '../vendas/dados.ts';
import { configRecibo, reciboDaVenda, salvarConfigRecibo, tokenDoRecibo } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let venda: string;
let vendaComCpf: string;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Recibo (teste web)');
  outra = await empresa('Recibo outra (teste web)');
  const q = { empresaId: ctx.empresaId, usuarioId: ctx.usuarioId };
  venda = await acesso.comEmpresa(ctx, async (tx) => {
    const p = await criarProduto(tx, { nome: 'Película', categoria: 'acessorio', codigoBarras: null, preco: 3000, estoqueMinimo: 0 }, { quantidade: 2, custo: 777 }, q);
    await abrirCaixa(tx, 0, q);
    await salvarConfigRecibo(tx, { endereco: 'Rua A, 1', whatsapp: '11987654321', termo: null }, q);
    const r = await finalizarVenda(tx, {
      linhas: [{ tipo: 'produto', id: p, quantidade: 1, preco: 3000 }], desconto: null,
      pagamentos: [{ forma: 'pix', valor: 3000 }], trocas: [], clienteId: null, cpfCliente: null, observacao: '',
    }, { editarPreco: true, descontoAcimaDoLimite: false });
    return r.vendaId;
  });
  vendaComCpf = await acesso.comEmpresa(ctx, async (tx) => {
    const p = await criarProduto(tx, { nome: 'Capinha', categoria: 'acessorio', codigoBarras: null, preco: 2000, estoqueMinimo: 0 }, { quantidade: 1, custo: 500 }, q);
    const c = await criarClienteRapido(tx, { nome: 'Cliente com CPF', whatsapp: '11912345678', origem: '' }, q);
    const r = await finalizarVenda(tx, {
      linhas: [{ tipo: 'produto', id: p, quantidade: 1, preco: 2000 }], desconto: null,
      pagamentos: [{ forma: 'pix', valor: 2000 }], trocas: [], clienteId: c.id, cpfCliente: '52998224725', observacao: '',
    }, { editarPreco: true, descontoAcimaDoLimite: false });
    return r.vendaId;
  });
});
after(async () => { await sql.end(); });

test('recibo da venda com os dados da loja e sem custo', async () => {
  const r = await acesso.comEmpresa(ctx, (tx) => reciboDaVenda(tx, venda));
  assert.equal(r!.loja.endereco, 'Rua A, 1');
  assert.equal(r!.total, 3000);
  assert.equal(r!.itens[0]!.descricao, 'Película');
  assert.ok(!JSON.stringify(r).includes('777'));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => configRecibo(tx))).whatsapp, '11987654321');
  assert.equal(await acesso.comEmpresa(outra, (tx) => reciboDaVenda(tx, venda)), null);
});

test('link: o token é criado uma vez e abre o recibo sem login; token errado não abre nada', async () => {
  const token = await acesso.comEmpresa(ctx, (tx) => tokenDoRecibo(tx, venda));
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => tokenDoRecibo(tx, venda)), token);
  const publico = await acesso.lerReciboPublico(token);
  assert.equal(publico!.total, 3000);
  assert.equal(publico!.loja.nome, 'Recibo (teste web)');
  assert.ok(!JSON.stringify(publico).includes('777'));
  assert.equal(await acesso.lerReciboPublico(token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A')), null);
  assert.equal(await acesso.lerReciboPublico('curto'), null);
  // a outra empresa não gera token para venda que não é dela
  await assert.rejects(acesso.comEmpresa(outra, (tx) => tokenDoRecibo(tx, venda)));
});

test('link do recibo: "Gerar link novo" troca o token e o anterior para de abrir', async () => {
  const antigo = await acesso.comEmpresa(ctx, (tx) => tokenDoRecibo(tx, venda));
  const novo = await acesso.comEmpresa(ctx, (tx) => tokenDoRecibo(tx, venda, true));
  assert.notEqual(novo, antigo);
  assert.equal(await acesso.lerReciboPublico(antigo), null);
  assert.equal((await acesso.lerReciboPublico(novo))!.total, 3000);
  assert.equal(await acesso.lerLogoDoLink('recibo', antigo), null);
  // sem pedir link novo, reaproveita o que ainda abre
  assert.equal(await acesso.comEmpresa(ctx, (tx) => tokenDoRecibo(tx, venda)), novo);
});

test('link do recibo: CPF do cliente mascarado; o recibo da loja continua completo', async () => {
  const token = await acesso.comEmpresa(ctx, (tx) => tokenDoRecibo(tx, vendaComCpf));
  const publico = await acesso.lerReciboPublico(token);
  assert.equal(publico!.cliente_documento, '***.982.247-**');
  assert.ok(!JSON.stringify(publico).includes('52998224725'));
  const naLoja = await acesso.comEmpresa(ctx, (tx) => reciboDaVenda(tx, vendaComCpf));
  assert.equal(naLoja!.cliente_documento, '52998224725');
});
