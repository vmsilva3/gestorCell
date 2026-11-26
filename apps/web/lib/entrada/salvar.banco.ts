// Integração: salvar a entrada como o app salva (montarEntrada + salvarEntrada).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { digitoLuhn, ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { montarEntrada, type DadosFormulario } from './formulario.ts';
import { conferirDuplicados, opcoesDaEntrada, salvarEntrada } from './salvar.ts';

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
  const c = await acesso.criarEmpresa({ empresa: 'Entrada (teste web)', loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}` });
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
});
