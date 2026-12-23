// Integração: salvar a entrada como o app salva (montarEntrada + salvarEntrada).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { digitoLuhn, ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { montarEntrada, type DadosFormulario } from './formulario.ts';
import { listarContasFinanceiras } from '../financeiro/contas.ts';
import { abrirCaixa } from '../caixa/dados.ts';
import { desfazerCompra, lerCompraCliente } from './compra.ts';
import { buscarVendedores, conferirDuplicados, mensagemJaEmEstoque, opcoesDaEntrada, pagamentoDaEntrada, salvarEntrada } from './salvar.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
const imei = (b: string) => b + digitoLuhn(b);
const HOJE = '2026-11-26';

const dados = (o: Partial<DadosFormulario> = {}): DadosFormulario => ({
  tipo: 'compra', fornecedorId: '', fornecedorNovo: 'ABE Cell', data: HOJE, moeda: 'BRL', cotacao: '', custosExtras: '30,00',
  margem: '20', statusInicial: 'disponivel', pagamento: 'prazo', vencimento: '2026-12-05', observacao: 'lista de hoje',
  itens: [
    { modeloId: 'iphone-13-128-estelar', imei: imei('35111111111111'), serial: '', condicao: 'seminovo', bateria: '90', custo: '2.000,00', preco: '' },
    { modeloId: 'iphone-13-128-estelar', imei: imei('35222222222222'), serial: '', condicao: 'seminovo', bateria: '85', custo: '1.000,00', preco: '1.400,00' },
  ],
  ...o,
});

async function salvar(d: DadosFormulario) {
  const m = montarEntrada(d, HOJE);
  assert.ok(m.ok, JSON.stringify(!m.ok && m.problemas));
  if (!m.ok) throw new Error('inválida');
  return acesso.comEmpresa(ctx, async (tx) => {
    const op = await opcoesDaEntrada(tx);
    return salvarEntrada(tx, m.entrada, op.lojaId, ctx.empresaId);
  });
}

before(async () => {
  const c = await acesso.criarEmpresa({ empresa: 'Entrada (teste web)', loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  ctx = { empresaId: c.empresaId, usuarioId: c.usuarioId };
});

after(async () => {
  await sql.end();
});

test('cria fornecedor, aparelhos com frete rateado, conta a pagar e auditoria', async () => {
  const r = await salvar(dados());
  assert.equal(r.numero, 1);
  assert.equal(r.itens, 2);
  const conferido = await acesso.comEmpresa(ctx, async (tx) => {
    const itens = await tx<{ custo: number; custo_extra: number; preco: number | null; status: string }[]>`
      select custo, custo_extra, preco, status from item_serializado where entrada_id = ${r.entradaId} order by custo desc`;
    const [conta] = await tx<{ valor: number; vencimento: string; pago_em: string | null }[]>`
      select valor, vencimento::text, pago_em::text from lancamento where origem_id = ${r.entradaId}`;
    const [forn] = await tx<{ n: number }[]>`select count(*)::int as n from pessoa where eh_fornecedor and nome = 'ABE Cell'`;
    const [aud] = await tx<{ usuario_ok: boolean }[]>`
      select usuario_id = ${ctx.usuarioId} as usuario_ok from auditoria where entidade = 'entrada' and entidade_id = ${r.entradaId}`;
    return { itens: [...itens], conta, forn, aud };
  });
  assert.deepEqual(conferido.itens.map((i) => i.custo_extra), [2000, 1000]);
  assert.equal(conferido.itens[1]?.preco, 140000);
  assert.ok((conferido.itens[0]?.preco ?? 0) >= 252500); // (2000 + 20) com margem de 20%
  assert.ok(conferido.itens.every((i) => i.status === 'disponivel'));
  assert.deepEqual(conferido.conta, { valor: 303000, vencimento: '2026-12-05', pago_em: null });
  assert.equal(conferido.forn?.n, 1);
  assert.equal(conferido.aud?.usuario_ok, true);
});

test('fornecedor com o mesmo nome é reaproveitado e o número segue', async () => {
  const r = await salvar(dados({
    fornecedorNovo: 'abe cell',
    itens: [{ modeloId: 'iphone-13-128-estelar', imei: imei('35333333333333'), serial: '', condicao: 'usado', bateria: '', custo: '500,00', preco: '' }],
  }));
  assert.equal(r.numero, 2);
  const [forn] = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from pessoa where eh_fornecedor`);
  assert.equal(forn?.n, 1);
});

test('IMEI que já está em estoque é recusado e nada é gravado', async () => {
  const antes = await acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from item_serializado`);
  await assert.rejects(
    salvar(dados({
      fornecedorNovo: 'Fornecedor Novo Que Não Deve Ficar',
      itens: [{ modeloId: 'iphone-13-128-estelar', imei: imei('35111111111111'), serial: '', condicao: 'seminovo', bateria: '', custo: '100,00', preco: '' }],
    })),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'IMEI_DUPLICADO',
  );
  const depois = await acesso.comEmpresa(ctx, async (tx) => {
    const [n] = await tx<{ n: number }[]>`select count(*)::int as n from item_serializado`;
    const [f] = await tx<{ n: number }[]>`select count(*)::int as n from pessoa where nome = 'Fornecedor Novo Que Não Deve Ficar'`;
    return { itens: n?.n, forn: f?.n };
  });
  assert.equal(depois.itens, antes[0]?.n);
  assert.equal(depois.forn, 0);
});

test('paga agora: quita a conta, tira o valor do saldo da conta escolhida e não mexe nas outras; a prazo não mexe no saldo', async () => {
  const saldos = () => acesso.comEmpresa(ctx, async (tx) => new Map((await listarContasFinanceiras(tx)).map((c) => [c.id, c.saldo])));
  const { contas, contaPadrao } = await acesso.comEmpresa(ctx, (tx) => opcoesDaEntrada(tx));
  const escolhida = contas.find((c) => c.id !== contaPadrao)!;
  const item = (b: string) => [{ modeloId: 'iphone-13-128-estelar', imei: imei(b), serial: '', condicao: 'usado', bateria: '', custo: '700,00', preco: '' }];
  const antes = await saldos();

  const paga = await salvar(dados({ pagamento: 'agora', contaPagamento: escolhida.id, vencimento: '', data: '2026-11-24', itens: item('35555555555555') }));
  const depois = await saldos();
  assert.equal(depois.get(escolhida.id), antes.get(escolhida.id)! - 73000); // aparelho + frete
  assert.equal(depois.get(contaPadrao), antes.get(contaPadrao));
  const [l] = await acesso.comEmpresa(ctx, (tx) => tx<{ valor_pago: number; pago_em: string; baixas: number }[]>`
    select valor_pago, pago_em::text, (select count(*)::int from lancamento_baixa b where b.lancamento_id = l.id) as baixas
      from lancamento l where origem_id = ${paga.entradaId}`);
  assert.deepEqual(l, { valor_pago: 73000, pago_em: '2026-11-24', baixas: 1 });
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => pagamentoDaEntrada(tx, paga.numero)),
    { valor: 73000, vencimento: '24/11/2026', pago: true, conta: escolhida.nome });

  const prazo = await salvar(dados({ itens: item('35666666666666') }));
  assert.deepEqual(await saldos(), depois);
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => pagamentoDaEntrada(tx, prazo.numero)),
    { valor: 73000, vencimento: '05/12/2026', pago: false, conta: null });
});

test('conta de outra loja ou que não existe: recusa e a entrada inteira é desfeita', async () => {
  const contar = () => acesso.comEmpresa(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from entrada`);
  const antes = await contar();
  await assert.rejects(
    salvar(dados({ pagamento: 'agora', contaPagamento: randomUUID(), itens: [{ modeloId: 'iphone-13-128-estelar', imei: imei('35777777777777'), serial: '', condicao: 'usado', bateria: '', custo: '700,00', preco: '' }] })),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'CONTA_NAO_ENCONTRADA',
  );
  assert.deepEqual(await contar(), antes);
});

test('estoque inicial (ajuste) não cria conta a pagar e pode entrar em revisão', async () => {
  const r = await salvar(dados({
    tipo: 'ajuste', fornecedorNovo: '', statusInicial: 'em_revisao', custosExtras: '',
    itens: [{ modeloId: 'iphone-13-128-estelar', imei: '', serial: 'f2lxk9abc1', condicao: 'usado', bateria: '', custo: '800,00', preco: '' }],
  }));
  const [res] = await acesso.comEmpresa(ctx, (tx) => tx<{ contas: number; status: string; serial: string }[]>`
    select (select count(*)::int from lancamento where origem_id = ${r.entradaId}) as contas,
           (select status from item_serializado where entrada_id = ${r.entradaId}) as status,
           (select serial from item_serializado where entrada_id = ${r.entradaId}) as serial`);
  assert.deepEqual(res, { contas: 0, status: 'em_revisao', serial: 'F2LXK9ABC1' });
});

test('opções da tela: loja, fornecedores e catálogo', async () => {
  const op = await acesso.comEmpresa(ctx, (tx) => opcoesDaEntrada(tx));
  assert.match(op.lojaId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(op.fornecedores.map((f) => f.nome), ['ABE Cell']);
  assert.ok(op.modelos.length > 100);
  assert.ok(op.modelos.some((m) => m.id === 'iphone-13-128-estelar'));
});

test('conferirDuplicados aponta a linha do IMEI que já está em estoque', async () => {
  const m = montarEntrada(dados({
    itens: [
      { modeloId: 'iphone-13-128-estelar', imei: imei('35999999999999'), serial: '', condicao: 'seminovo', bateria: '', custo: '1,00', preco: '' },
      { modeloId: 'iphone-13-128-estelar', imei: imei('35222222222222'), serial: '', condicao: 'seminovo', bateria: '', custo: '1,00', preco: '' },
    ],
  }), HOJE);
  assert.ok(m.ok);
  if (!m.ok) return;
  const problemas = await acesso.comEmpresa(ctx, (tx) => conferirDuplicados(tx, m.entrada));
  assert.deepEqual(problemas.map((p) => `${p.linha}:${p.campo}:${p.codigo}`), ['2:imei1:JA_EM_ESTOQUE']);
  // diz qual aparelho e leva à ficha (tela 23: erro junto do campo, dizendo o que fazer)
  assert.match(problemas[0]!.mensagem, /^Este IMEI já está no estoque \(.+\)\.$/);
  assert.match(problemas[0]!.link ?? '', /^\/estoque\/[0-9a-f-]{36}$/);
});

test('mensagemJaEmEstoque diz o aparelho e a data da entrada', () => {
  assert.equal(mensagemJaEmEstoque('imei1', { modelo: 'iPhone 16', capacidadeGb: 128, cor: 'Branco', data: '2026-10-02' }),
    'Este IMEI já está no estoque (iPhone 16 128 GB Branco, entrada de 02/10).');
  assert.equal(mensagemJaEmEstoque('serial', { modelo: 'Moto G', capacidadeGb: null, cor: null, data: null }),
    'Este número de série já está no estoque (Moto G).');
});

test('compra de cliente: sem caixa recusa; com caixa grava, guarda o CPF, sai do caixa, monta o termo e desfaz', async () => {
  const [cli] = await acesso.comEmpresa(ctx, (tx) => tx<{ id: string }[]>`
    insert into pessoa (empresa_id, nome, whatsapp, eh_cliente) values (${ctx.empresaId}, 'João Usado', '11987654321', true) returning id`);
  const compra = (o: Partial<DadosFormulario> = {}) => dados({
    tipo: 'cliente', fornecedorNovo: '', custosExtras: '', statusInicial: 'em_revisao', clienteId: cli!.id, clienteCpf: '529.982.247-25', formaCompra: 'pix',
    data: '2000-01-01', // a compra de cliente é sempre de hoje: o dinheiro sai do caixa agora
    itens: [{ modeloId: 'iphone-13-128-estelar', imei: imei('35444444444444'), serial: '', condicao: 'usado', bateria: '80', custo: '1.200,00', preco: '',
      checklist: { conta: true, liga: true, tela: false } }],
    ...o,
  });
  await assert.rejects(salvar(compra()), (e: unknown) => e instanceof ErroDominio && e.codigo === 'CAIXA_FECHADO');
  const caixa = await acesso.comEmpresa(ctx, (tx) => abrirCaixa(tx, 10000, ctx));
  const r = await salvar(compra());
  const conferido = await acesso.comEmpresa(ctx, async (tx) => {
    const [en] = await tx<{ tipo: string; data: string; total: number }[]>`select tipo, data::text, total from entrada where id = ${r.entradaId}`;
    const [mov] = await tx<{ caixa_id: string; forma: string; valor: number }[]>`select caixa_id, forma, valor from caixa_movimento where origem_id = ${r.entradaId}`;
    const [p] = await tx<{ documento: string }[]>`select documento from pessoa where id = ${cli!.id}`;
    const contas = await tx`select 1 from lancamento where origem_id = ${r.entradaId}`;
    return { en, mov, p, contas: contas.length };
  });
  assert.deepEqual(conferido.en, { tipo: 'cliente', data: HOJE, total: 120000 });
  assert.deepEqual(conferido.mov, { caixa_id: caixa, forma: 'pix', valor: 120000 });
  assert.equal(conferido.p?.documento, '52998224725');
  assert.equal(conferido.contas, 0);

  const termo = await acesso.comEmpresa(ctx, (tx) => lerCompraCliente(tx, r.entradaId));
  assert.equal(termo?.cliente, 'João Usado');
  assert.equal(termo?.forma, 'pix');
  assert.deepEqual(termo?.aparelhos.map((a) => a.problemas.length > 0), [true]);
  assert.equal(termo?.naoDesfaz, null);
  assert.deepEqual((await acesso.comEmpresa(ctx, (tx) => buscarVendedores(tx, '529982'))).map((v) => v.nome), ['João Usado']);

  const d = await acesso.comEmpresa(ctx, (tx) => desfazerCompra(tx, r.entradaId, 'Cliente desistiu'));
  assert.deepEqual(d, { numero: r.numero, itens: 1, valor: 120000 });
  const depois = await acesso.comEmpresa(ctx, (tx) => lerCompraCliente(tx, r.entradaId));
  assert.equal(depois?.desfeita?.motivo, 'Cliente desistiu');
  assert.match(depois?.naoDesfaz ?? '', /já foi desfeita/);
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => desfazerCompra(tx, r.entradaId, 'de novo')),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'COMPRA_JA_DESFEITA');
  // o mesmo aparelho pode ser comprado de novo: saiu do estoque
  assert.ok((await salvar(compra())).numero > r.numero);
});
