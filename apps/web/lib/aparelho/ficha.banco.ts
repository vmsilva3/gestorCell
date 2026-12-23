// Integração: ficha do aparelho e ações, como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { digitoLuhn, ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { montarEntrada } from '../entrada/formulario.ts';
import { opcoesDaEntrada, salvarEntrada } from '../entrada/salvar.ts';
import { alterarPreco, darBaixa, estornarBaixa, lerFicha, mudarSituacao } from './ficha.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let id: string;
const imei = (b: string) => b + digitoLuhn(b);
const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Ana Dona', email: 'a@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Ficha (teste web)');
  outra = await empresa('Ficha outra (teste web)');
  const { contaPadrao } = await acesso.comEmpresa(ctx, (tx) => opcoesDaEntrada(tx));
  const m = montarEntrada({
    tipo: 'compra', fornecedorId: '', fornecedorNovo: 'Forn Ficha', data: '2026-11-20', moeda: 'BRL', cotacao: '', custosExtras: '20,00',
    margem: '', statusInicial: 'em_revisao', pagamento: 'agora', contaPagamento: contaPadrao, vencimento: '', observacao: '',
    itens: [{ modeloId: 'iphone-13-128-estelar', imei: imei('35444444444444'), serial: '', condicao: 'seminovo', bateria: '89', custo: '2.000,00', preco: '2.600,00' }],
  }, '2026-11-26');
  assert.ok(m.ok);
  if (!m.ok) return;
  await acesso.comEmpresa(ctx, async (tx) => {
    const op = await opcoesDaEntrada(tx);
    await salvarEntrada(tx, m.entrada, op.lojaId, ctx.empresaId);
    const [i] = await tx<{ id: string }[]>`select id from item_serializado limit 1`;
    id = i?.id ?? '';
  });
});

after(async () => {
  await sql.end();
});

test('ficha com dados, origem e histórico da entrada', async () => {
  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, id, true));
  assert.ok(f);
  assert.equal(f.modelo, 'iPhone 13');
  assert.equal(f.status, 'em_revisao');
  assert.equal(f.custo, 200000);
  assert.equal(f.custoExtra, 2000);
  // a ficha agora leva o id da entrada (link do termo da compra de cliente)
  assert.match(f.entrada?.id ?? '', /^[0-9a-f-]{36}$/);
  assert.deepEqual({ ...f.entrada, id: undefined }, { id: undefined, numero: 1, data: '2026-11-20', tipo: 'compra', fornecedor: 'Forn Ficha' });
  const oQue = f.historico.map((h) => h.oQue);
  assert.ok(oQue[0]?.startsWith('Entrada EN 000001 · compra do fornecedor Forn Ficha'));
  assert.ok(oQue.includes('Frete e outros custos rateados'));
  assert.ok(oQue.includes('Entrou como Em revisão'));
  assert.equal(f.historico.find((h) => h.oQue.startsWith('Entrada'))?.quem, 'Ana Dona');
});

test('sem permissão de custo, custo e valores do histórico não saem', async () => {
  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, id, false));
  assert.ok(f);
  assert.equal(f.custo, null);
  assert.equal(f.custoExtra, null);
  assert.ok(f.historico.every((h) => h.valor === null));
  assert.ok(!f.historico.some((h) => h.oQue.startsWith('Frete')));
});

test('outra empresa não vê a ficha; id inválido não vai ao banco', async () => {
  assert.equal(await acesso.comEmpresa(outra, (tx) => lerFicha(tx, id, true)), null);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, "x' or 1=1 --", true)), null);
});

test('mudar situação registra no histórico e na auditoria; transição proibida é recusada', async () => {
  await acesso.comEmpresa(ctx, (tx) => mudarSituacao(tx, id, 'disponivel', q()));
  await assert.rejects(
    acesso.comEmpresa(ctx, (tx) => mudarSituacao(tx, id, 'devolvido', q())),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'TRANSICAO_INVALIDA',
  );
  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, id, true));
  assert.equal(f?.status, 'disponivel');
  const ev = f?.historico.find((h) => h.oQue === 'Situação: Em revisão → Disponível');
  assert.equal(ev?.quem, 'Ana Dona');
});

test('alterar preço entra no histórico; mesmo preço não grava de novo', async () => {
  await acesso.comEmpresa(ctx, (tx) => alterarPreco(tx, id, 279000, q()));
  await acesso.comEmpresa(ctx, (tx) => alterarPreco(tx, id, 279000, q()));
  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, id, true));
  assert.equal(f?.preco, 279000);
  assert.deepEqual(f?.historico.filter((h) => h.oQue.startsWith('Preço')).map((h) => h.oQue), ['Preço: R$ 2.600,00 → R$ 2.790,00']);
});

test('baixa com motivo fecha o aparelho; depois não muda preço nem situação', async () => {
  await acesso.comEmpresa(ctx, (tx) => darBaixa(tx, id, 'Perda: caiu na bancada', q()));
  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, id, true));
  assert.equal(f?.status, 'baixado');
  assert.equal(f?.motivoBaixa, 'Perda: caiu na bancada');
  assert.ok(f?.historico.some((h) => h.oQue === 'Situação: Disponível → Baixado · Perda: caiu na bancada'));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => alterarPreco(tx, id, 1, q())), (e: unknown) => e instanceof ErroDominio && e.codigo === 'PRECO_FECHADO');
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => mudarSituacao(tx, id, 'disponivel', q())), ErroDominio);
});

test('estornar baixa: com motivo, volta em revisão e a baixa continua no histórico', async () => {
  const cod = (c: string) => (e: unknown) => e instanceof ErroDominio && e.codigo === c;
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => estornarBaixa(tx, id, '   ')), cod('MOTIVO_OBRIGATORIO'));
  await assert.rejects(acesso.comEmpresa(outra, (tx) => estornarBaixa(tx, id, 'engano')), cod('APARELHO_NAO_ENCONTRADO'));
  await acesso.comEmpresa(ctx, (tx) => estornarBaixa(tx, id, ' Achado  no balcão '));
  const f = await acesso.comEmpresa(ctx, (tx) => lerFicha(tx, id, true));
  assert.equal(f?.status, 'em_revisao');
  assert.equal(f?.motivoBaixa, null);
  assert.ok(f?.historico.some((h) => h.oQue === 'Situação: Disponível → Baixado · Perda: caiu na bancada'));
  const ev = f?.historico.find((h) => h.oQue === 'Baixa estornada → Em revisão · Achado no balcão');
  assert.equal(ev?.quem, 'Ana Dona');
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => estornarBaixa(tx, id, 'de novo')), cod('APARELHO_NAO_BAIXADO'));
  // baixa do sistema (troca devolvida ao cliente) não se estorna
  await acesso.comEmpresa(ctx, (tx) => darBaixa(tx, id, 'Devolvido ao cliente: cancelamento da venda #9', q()));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => estornarBaixa(tx, id, 'engano')), cod('BAIXA_DO_SISTEMA'));
});

test('outra empresa não altera o aparelho', async () => {
  await assert.rejects(
    acesso.comEmpresa(outra, (tx) => alterarPreco(tx, id, 1, { empresaId: outra.empresaId, usuarioId: outra.usuarioId })),
    (e: unknown) => e instanceof ErroDominio && e.codigo === 'APARELHO_NAO_ENCONTRADO',
  );
});
