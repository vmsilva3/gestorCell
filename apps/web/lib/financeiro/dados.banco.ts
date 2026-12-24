// Integração: Financeiro (abas, cartões e planilha do contador) como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hojeNoFuso } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { ajustarSaldo, extratoDaConta, listarContasFinanceiras } from './contas.ts';
import { definirAtivoFornecedor, lerFornecedores, opcoesDePessoa } from '../fornecedores/dados.ts';
import { baixarConta, criarContas, editarConta, listarContas, movimentosDoPeriodo, resumoFinanceiro, totalDasContas } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';
import { opcoesDaEntrada } from '../entrada/salvar.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let pecas: string;
const hoje = hojeNoFuso();
const inicioMes = `${hoje.slice(0, 8)}01`;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Financeiro (teste web)');
  outra = await empresa('Financeiro outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [cli] = await tx<{ id: string }[]>`insert into pessoa (empresa_id, nome, whatsapp, eh_cliente) values (${ctx.empresaId}, 'Lucas Martins', '21987650105', true) returning id`;
    const [f] = await tx<{ id: string }[]>`insert into pessoa (empresa_id, nome, tipo_pessoa, documento, eh_fornecedor) values (${ctx.empresaId}, 'Distribuidora X', 'PJ', '11222333000181', true) returning id`;
    const [a] = await tx<{ id: string }[]>`
      insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, categoria, natureza)
      values (${ctx.empresaId}, 'pagar', 'Peças', ${f!.id}, 136000, ${hoje}::date, 'manual', 'Peças para OS', 'variavel') returning id`;
    pecas = a!.id;
    await tx`insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, origem) values
               (${ctx.empresaId}, 'pagar', 'Aluguel de daqui a 2 meses', 480000, ${hoje}::date + 60, 'manual'),
               (${ctx.empresaId}, 'receber', 'Repasse da maquininha', 1482000, ${hoje}::date + 1, 'manual')`;
    await tx`insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, parcela, parcelas)
             values (${ctx.empresaId}, 'receber', 'Crediário', ${cli!.id}, 48000, ${hoje}::date - 5, 'migracao', true, 2, 5)`;
  });
});
after(async () => { await sql.end(); });

test('fornecedor e cliente da conta: opcional, reaproveita o nome, cria o novo e vale para as parcelas', async () => {
  // loja própria: o teste da planilha conta com a "outra" sem nenhuma conta
  const quem = await empresa('Financeiro fornecedores (teste web)');
  await acesso.comEmpresa(quem, async (tx) => {
    const base = { categoria: null, natureza: null, valor: 30000, vencimento: hoje, observacao: null, repeticao: { tipo: 'unica' } as const };
    const [dist] = await tx<{ id: string }[]>`insert into pessoa (empresa_id, nome, eh_fornecedor) values (${quem.empresaId}, 'Distribuidora Y', true) returning id`;
    await criarContas(tx, { ...base, tipo: 'pagar', descricao: 'Energia', repeticao: { tipo: 'parcelas', vezes: 3 }, pessoa: { id: '', nome: ' Companhia  de energia ' } }, quem);
    await criarContas(tx, { ...base, tipo: 'pagar', descricao: 'Energia extra', pessoa: { id: '', nome: 'companhia de energia' } }, quem);
    await criarContas(tx, { ...base, tipo: 'pagar', descricao: 'Peças avulsas', pessoa: { id: '', nome: 'Distribuidora Y' } }, quem);
    await criarContas(tx, { ...base, tipo: 'pagar', descricao: 'Sem nome', pessoa: { id: '', nome: '   ' } }, quem);
    await criarContas(tx, { ...base, tipo: 'receber', descricao: 'Serviço', pessoa: { id: '', nome: 'Ana Lima' } }, quem);

    const pagar = await listarContas(tx, 'pagar', 'todas', hoje, '');
    assert.deepEqual(Object.fromEntries(pagar.map((c) => [c.descricao, c.pessoa])), {
      'Energia (1/3)': 'Companhia de energia', 'Energia (2/3)': 'Companhia de energia', 'Energia (3/3)': 'Companhia de energia',
      'Energia extra': 'Companhia de energia', 'Peças avulsas': 'Distribuidora Y', 'Sem nome': null,
    });
    // a distribuidora é um cadastro só nas duas listas; a de energia não vai para a entrada
    const listas = await lerFornecedores(tx);
    assert.deepEqual(listas.aparelhos.map((f) => f.nome), ['Distribuidora Y']);
    assert.deepEqual(listas.contas.map((f) => f.nome), ['Companhia de energia', 'Distribuidora Y']);
    assert.equal(listas.contas[1]!.id, dist!.id);

    await definirAtivoFornecedor(tx, 'contas', dist!.id, false);
    const opcoes = await opcoesDePessoa(tx);
    assert.deepEqual(opcoes.pagar.map((o) => o.rotulo), ['Companhia de energia']);
    assert.deepEqual(opcoes.receber.map((o) => o.rotulo), ['Ana Lima']);
    assert.equal((await lerFornecedores(tx)).aparelhos[0]!.ativo, true);
  });
});

test('listas incluem o fornecedor 501 e distinguem clientes homônimos nas posições 1000 e 1001', async () => {
  const quem = await empresa('Financeiro listas grandes (teste web)');
  await acesso.comEmpresa(quem, async (tx) => {
    await tx`insert into pessoa (empresa_id, nome, eh_cliente, eh_fornecedor, eh_fornecedor_conta)
      select ${quem.empresaId}, case when n >= 1000 then 'Zilda' else 'Pessoa ' || n end,
             true, n <= 501, n <= 501 from generate_series(1, 1001) as serie(n)`;
    const opcoes = await opcoesDePessoa(tx);
    assert.equal(opcoes.receber.length, 1001);
    assert.deepEqual(opcoes.receber.slice(-2).map(o => o.rotulo), ['Zilda · cadastro 1', 'Zilda · cadastro 2']);
    assert.equal(opcoes.pagar.length, 501);
    const listas = await lerFornecedores(tx);
    assert.equal(listas.contas.length, 501);
    assert.equal(listas.aparelhos.length, 501);
    assert.equal((await opcoesDaEntrada(tx)).fornecedores.length, 501);
  });
});

test('abas: a receber sem o crediário; crediário com o WhatsApp do cliente', async () => {
  await acesso.comEmpresa(ctx, async (tx) => {
    assert.deepEqual((await listarContas(tx, 'receber', 'todas', hoje, '')).map((c) => c.descricao), ['Repasse da maquininha']);
    const cred = await listarContas(tx, 'crediario', 'todas', hoje, '');
    assert.deepEqual(cred.map((c) => [c.pessoa, c.whatsapp, c.parcela, c.parcelas]), [['Lucas Martins', '21987650105', 2, 5]]);
    assert.equal((await listarContas(tx, 'pagar', 'todas', hoje, 'distribuidora')).length, 1);
  });
});

test('cartões: a receber e a pagar até 30 dias (o vencido entra), taxas do mês', async () => {
  await acesso.comEmpresa(ctx, async (tx) => {
    assert.deepEqual(await resumoFinanceiro(tx, hoje), { aReceber: 1482000 + 48000, aPagar: 136000, taxasMes: 0, receberVencido: 48000, pagarVencido: 0 });
  });
});

test('lista e total: abre em vencidas + 30 dias e bate com os cartões; paga em parte soma só o que falta', async () => {
  const quem = await empresa('Financeiro vence agora (teste web)');
  await acesso.comEmpresa(quem, async (tx) => {
    const [cli] = await tx<{ id: string }[]>`insert into pessoa (empresa_id, nome, eh_cliente) values (${quem.empresaId}, 'Ana Lima', true) returning id`;
    const [parcial] = await tx<{ id: string }[]>`
      insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, origem) values (${quem.empresaId}, 'pagar', 'Vencida', 50000, ${hoje}::date - 1, 'manual') returning id`;
    await tx`insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, pago_em, cancelado_em, crediario) values
               (${quem.empresaId}, 'pagar', 'Hoje', 12000, ${hoje}::date, 'manual', null, null, false),
               (${quem.empresaId}, 'pagar', 'Dia 30', 9000, ${hoje}::date + 30, 'manual', null, null, false),
               (${quem.empresaId}, 'pagar', 'Dia 31', 7000, ${hoje}::date + 31, 'manual', null, null, false),
               (${quem.empresaId}, 'pagar', 'Paga', 300, ${hoje}::date, 'entrada', ${hoje}::date, null, false),
               (${quem.empresaId}, 'pagar', 'Cancelada', 400, ${hoje}::date, 'manual', null, now(), false),
               (${quem.empresaId}, 'receber', 'Repasse', 200000, ${hoje}::date + 5, 'manual', null, null, false)`;
    await tx`insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, parcela, parcelas) values
               (${quem.empresaId}, 'receber', 'Parcela', ${cli!.id}, 30000, ${hoje}::date + 6, 'migracao', true, 1, 2),
               (${quem.empresaId}, 'receber', 'Parcela longe', ${cli!.id}, 30000, ${hoje}::date + 90, 'migracao', true, 2, 2)`;
    await baixarConta(tx, parcial!.id, 20000, hoje, '', (await listarContasFinanceiras(tx, true))[0]!.id);

    const nomes = async (filtro: Parameters<typeof listarContas>[2]) => (await listarContas(tx, 'pagar', filtro, hoje, '')).map((c) => c.descricao);
    const total = (aba: Parameters<typeof listarContas>[1], filtro: Parameters<typeof listarContas>[2], busca = '') => totalDasContas(tx, aba, filtro, hoje, busca);
    assert.deepEqual(await nomes('proximos'), ['Vencida', 'Hoje', 'Dia 30']);
    assert.deepEqual(await nomes('vencidas'), ['Vencida']);
    assert.deepEqual(await nomes('todas'), ['Vencida', 'Hoje', 'Dia 30', 'Dia 31']);
    assert.deepEqual(await nomes('pagas'), ['Paga']);
    const mes = await nomes('mes');
    assert.ok(mes.includes('Hoje') && !mes.includes('Paga') && !mes.includes('Cancelada') && !mes.includes('Dia 31'));

    const cartoes = await resumoFinanceiro(tx, hoje);
    assert.deepEqual(await total('pagar', 'proximos'), { quantidade: 3, total: 51000 });
    assert.equal(cartoes.aPagar, 51000);
    assert.equal((await total('pagar', 'vencidas')).total, cartoes.pagarVencido);
    assert.equal((await total('receber', 'proximos')).total + (await total('crediario', 'proximos')).total, cartoes.aReceber);
    assert.deepEqual(await total('pagar', 'pagas'), { quantidade: 1, total: 300 });
    assert.deepEqual(await total('pagar', 'todas', 'dia 3'), { quantidade: 2, total: 16000 });
  });
  await acesso.comEmpresa(outra, async (tx) => assert.deepEqual(await totalDasContas(tx, 'pagar', 'todas', hoje, ''), { quantidade: 0, total: 0 }));
});

test('planilha do contador: baixas e contas já pagas do período, com CNPJ de empresa', async () => {
  await acesso.comEmpresa(ctx, async (tx) => {
    const conta = (await listarContasFinanceiras(tx, true))[0]!.id;
    await baixarConta(tx, pecas, 36000, hoje, '', conta);
    const m = await movimentosDoPeriodo(tx, inicioMes, hoje);
    assert.equal(m.length, 1);
    assert.deepEqual({ ...m[0] }, {
      data: hoje.split('-').reverse().join('/'), tipo: 'pagar', descricao: 'Peças', categoria: 'Peças para OS', natureza: 'variavel',
      pessoa: 'Distribuidora X', documento: '11222333000181', vencimento: hoje.split('-').reverse().join('/'), valor: 36000,
    });
    // conta que já nasce paga (entrada paga na hora) entra pela data do pagamento; exemplo não entra
    await tx`insert into lancamento (empresa_id, tipo, descricao, valor, vencimento, pago_em, origem, exemplo) values
               (${ctx.empresaId}, 'pagar', 'Entrada paga na hora', 493000, ${hoje}::date, ${hoje}::date, 'entrada', false),
               (${ctx.empresaId}, 'pagar', 'Entrada de exemplo', 100, ${hoje}::date, ${hoje}::date, 'entrada', true)`;
    const todos = await movimentosDoPeriodo(tx, inicioMes, hoje);
    assert.deepEqual(todos.map((x) => [x.descricao, x.valor]), [['Peças', 36000], ['Entrada paga na hora', 493000]]);
  });
  await acesso.comEmpresa(outra, async (tx) => {
    assert.deepEqual(await movimentosDoPeriodo(tx, inicioMes, hoje), []);
    assert.deepEqual(await resumoFinanceiro(tx, hoje), { aReceber: 0, aPagar: 0, taxasMes: 0, receberVencido: 0, pagarVencido: 0 });
  });
});

test('editar conta: grava só o que mudou, nas próximas também, e o fornecedor novo entra no cadastro', async () => {
  const quem = await empresa('Financeiro editar (teste web)');
  await acesso.comEmpresa(quem, async (tx) => {
    await criarContas(tx, { tipo: 'pagar', descricao: 'Internet', categoria: null, natureza: null, valor: 10000, vencimento: hoje, observacao: null, repeticao: { tipo: 'mensal', vezes: 3 } }, quem);
    const [primeira] = await listarContas(tx, 'pagar', 'todas', hoje, '');
    assert.equal(await editarConta(tx, primeira!.id, { descricao: 'Internet', valor: '100,00' }, true, quem), 0);
    assert.equal(await editarConta(tx, primeira!.id, { valor: '120,00', pessoa: { id: '', nome: 'Provedor Novo' } }, true, quem), 3);
    const depois = await listarContas(tx, 'pagar', 'todas', hoje, '');
    assert.deepEqual(depois.map((c) => [c.descricao, c.valor, c.pessoa]), [
      ['Internet (1/3)', 12000, 'Provedor Novo'], ['Internet (2/3)', 12000, 'Provedor Novo'], ['Internet (3/3)', 12000, 'Provedor Novo'],
    ]);
  });
});

test('ajustar saldo: entra no extrato da conta, soma no saldo e exige motivo', async () => {
  const quem = await empresa('Financeiro ajuste (teste web)');
  const caixaId = await acesso.comEmpresa(quem, async (tx) => (await listarContasFinanceiras(tx)).filter((c) => c.padraoDinheiro)[0]!.id);
  // o erro derruba a transação: fica numa chamada à parte
  await assert.rejects(acesso.comEmpresa(quem, (tx) => ajustarSaldo(tx, caixaId, 100, hoje, ' ')), /Diga o motivo do ajuste/);
  await acesso.comEmpresa(quem, async (tx) => {
    const caixa = { id: caixaId };
    await ajustarSaldo(tx, caixa.id, 626413, hoje, 'Dinheiro que já existia');
    const extrato = await extratoDaConta(tx, caixa.id);
    assert.equal(extrato!.conta.saldo, 626413);
    assert.deepEqual(extrato!.movimentos.map((m) => [m.origem, m.valor, m.descricao]), [['ajuste', 626413, 'Ajuste: Dinheiro que já existia']]);
  });
});
