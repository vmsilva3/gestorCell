// Integração: números da tela do Caixa e resumo do fechamento, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { criarMaquininha } from '../maquininhas/dados.ts';
import { criarProduto } from '../produtos/dados.ts';
import { finalizarVenda } from '../vendas/dados.ts';
import type { Carrinho } from '../vendas/regras.ts';
import { abrirCaixa, fecharCaixa, lerCaixa } from './dados.ts';
import { aReceberDasMaquininhas, resumoParaDono, salvarWhatsappDono, vendasDeHoje, vendasDoCaixa, whatsappDono } from './painel.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let produto: string;
let maq: string;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });
const erro = (codigo: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === codigo;
const todos = { editarPreco: true, descontoAcimaDoLimite: false };
const carrinho = (c: Partial<Carrinho>): Carrinho => ({ linhas: [], desconto: null, pagamentos: [], trocas: [], clienteId: null, cpfCliente: null, observacao: '', ...c }) as Carrinho;

before(async () => {
  ctx = await empresa('Painel do caixa (teste web)');
  outra = await empresa('Painel do caixa outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    produto = await criarProduto(tx, { nome: 'Fone Bluetooth', categoria: 'acessorio', codigoBarras: null, preco: 10000, estoqueMinimo: 0 },
      { quantidade: 5, custo: 3000 }, q());
    maq = await criarMaquininha(tx, { nome: 'Azul', debitoBps: 200, creditoBps: [400], prazoDebitoDias: 1, prazoCreditoDias: 30 }, q());
  });
});
after(async () => { await sql.end(); });

test('WhatsApp do dono: aceita com máscara e 55, recusa inválido, vazio apaga, cada empresa o seu', async () => {
  assert.equal(await acesso.comEmpresa(ctx, whatsappDono), null);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => salvarWhatsappDono(tx, '+55 (21) 99999-8888', q())), '21999998888');
  assert.equal(await acesso.comEmpresa(ctx, whatsappDono), '21999998888');
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => salvarWhatsappDono(tx, '1234', q())), erro('WHATSAPP_INVALIDO'));
  assert.equal(await acesso.comEmpresa(outra, whatsappDono), null);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => salvarWhatsappDono(tx, '  ', q())), null);
  assert.equal(await acesso.comEmpresa(ctx, whatsappDono), null);
});

test('vendas de hoje, a receber da maquininha (líquido) e resumo do fechamento para o dono', async () => {
  const caixaId = await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 5000, q()));
  await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'produto', id: produto, quantidade: 2, preco: 10000 }],
    pagamentos: [{ forma: 'debito', valor: 10000, maquininhaId: maq }, { forma: 'dinheiro', valor: 10000 }],
  }), todos));
  await acesso.comEmpresa(ctx, (tx) => finalizarVenda(tx, carrinho({
    linhas: [{ tipo: 'produto', id: produto, quantidade: 1, preco: 10000 }], pagamentos: [{ forma: 'pix', valor: 10000 }],
  }), todos));

  assert.deepEqual(await acesso.comEmpresa(ctx, vendasDeHoje), { quantidade: 2, total: 30000 });
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => vendasDoCaixa(tx, caixaId)), { quantidade: 2, total: 30000 });
  assert.deepEqual(await acesso.comEmpresa(outra, vendasDeHoje), { quantidade: 0, total: 0 });
  // débito de R$ 100 com 2% cai amanhã: R$ 98
  assert.deepEqual(await acesso.comEmpresa(ctx, aReceberDasMaquininhas), [{ id: maq, nome: 'Azul', aReceber: 9800 }]);
  assert.deepEqual(await acesso.comEmpresa(outra, aReceberDasMaquininhas), []);

  // aberto: ainda não tem resumo
  const aberto = await acesso.comEmpresa(ctx, (tx) => lerCaixa(tx, caixaId));
  assert.equal(await acesso.comEmpresa(ctx, (tx) => resumoParaDono(tx, aberto!)), null);

  // só o dinheiro contado: Pix e débito valem o esperado ("confere")
  await acesso.comEmpresa(ctx, (tx) => fecharCaixa(tx, caixaId, { dinheiro: 13000 }, 'troco dado a mais', q()));
  const fechado = await acesso.comEmpresa(ctx, (tx) => lerCaixa(tx, caixaId));
  assert.deepEqual(fechado!.conferencia!.contado, { dinheiro: 13000, pix: 10000, debito: 10000, credito: 0 });
  const semNumero = await acesso.comEmpresa(ctx, (tx) => resumoParaDono(tx, fechado!));
  assert.equal(semNumero!.temNumero, false);
  assert.ok(semNumero!.link.startsWith('https://wa.me/?text='));
  assert.match(semNumero!.texto, /Fechamento do caixa · Painel do caixa \(teste web\)/);
  assert.match(semNumero!.texto, /Vendas: R\$ 300,00 \(2 vendas\)/);
  assert.match(semNumero!.texto, /Dinheiro: esperado R\$ 150,00, contado R\$ 130,00 · faltou R\$ 20,00/);
  assert.match(semNumero!.texto, /motivo: troco dado a mais/);

  await acesso.comEmpresa(ctx, (tx) => salvarWhatsappDono(tx, '11987654321', q()));
  const comNumero = await acesso.comEmpresa(ctx, (tx) => resumoParaDono(tx, fechado!));
  assert.ok(comNumero!.link.startsWith('https://wa.me/5511987654321?text='));
});
