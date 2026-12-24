// Integração: Crediário (recebido no mês e ficha do cliente) como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hojeNoFuso } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { contaPadraoDaBaixa, listarContasFinanceiras } from './contas.ts';
import { definirLimite, fichaCrediario, limiteNaVenda, receberParcela, recebidoNoMes } from './crediario.ts';
import { agruparCrediarios } from './crediario-regras.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;
let cliente: string;
let parcelas: string[];
const hoje = hojeNoFuso();

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Crediário (teste web)');
  outra = await empresa('Crediário outra (teste web)');
  await acesso.comEmpresa(ctx, async (tx) => {
    const [c] = await tx<{ id: string }[]>`insert into pessoa (empresa_id, nome, whatsapp, eh_cliente, limite_crediario) values (${ctx.empresaId}, 'Bruno Lima', '21987650105', true, 150000) returning id`;
    cliente = c!.id;
    const grupo = randomUUID();
    const linhas = await tx<{ id: string }[]>`
      insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, grupo_id, parcela, parcelas)
      select ${ctx.empresaId}, 'receber', 'Crediário ' || n || '/3', ${cliente}, 17000, ${hoje}::date + (n - 2) * 30, 'manual', true, ${grupo}::uuid, n, 3
        from generate_series(1, 3) n order by n returning id`;
    parcelas = linhas.map((l) => l.id);
    await tx`insert into lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario)
             values (${ctx.empresaId}, 'receber', 'iPhone 8 · parcela 4', ${cliente}, 30000, ${hoje}::date + 10, 'migracao', true)`;
  });
});
after(async () => { await sql.end(); });

test('receber parcela entra no recebido do mês e a ficha mostra a paga junto das abertas', async () => {
  await acesso.comEmpresa(ctx, async (tx) => {
    const conta = (await contaPadraoDaBaixa(tx)) ?? (await listarContasFinanceiras(tx, true))[0]!.id;
    const parcial = await receberParcela(tx, parcelas[0]!, { valorTexto: '50,00', data: hoje, destino: { contaId: conta }, cobrarEncargos: false }, { empresaId: ctx.empresaId });
    assert.deepEqual(parcial, { quitado: false, encargos: 0, clienteId: cliente });
    const resto = await receberParcela(tx, parcelas[0]!, { valorTexto: '', data: hoje, destino: { contaId: conta }, cobrarEncargos: false }, { empresaId: ctx.empresaId });
    assert.equal(resto.quitado, true);
    assert.deepEqual(await recebidoNoMes(tx, hoje), { valor: 17000, parcelas: 1 });

    const ficha = await fichaCrediario(tx, cliente);
    assert.equal(ficha?.nome, 'Bruno Lima');
    assert.equal(ficha?.limite, 150000);
    const grupos = agruparCrediarios(ficha!.parcelas);
    assert.equal(grupos.length, 2);
    const venda = grupos.find((g) => g.parcelas.length === 3)!;
    assert.deepEqual(venda.parcelas.map((p) => [p.parcela, Boolean(p.pagoEm)]), [[1, true], [2, false], [3, false]]);
    assert.equal(grupos.find((g) => g.parcelas.length === 1)!.produto, 'iPhone 8');
  });
});

test('outra empresa não vê a ficha nem o recebido', async () => {
  await acesso.comEmpresa(outra, async (tx) => {
    assert.equal(await fichaCrediario(tx, cliente), null);
    assert.deepEqual(await recebidoNoMes(tx, hoje), { valor: 0, parcelas: 0 });
    assert.equal(await fichaCrediario(tx, 'não é id'), null);
  });
});

test('limite na venda: conta as parcelas em aberto e só mostra a dívida a quem pode definir', async () => {
  await acesso.comEmpresa(ctx, async (tx) => {
    // em aberto: 2 parcelas de 170 + 300 = 640; limite 1.500
    assert.deepEqual(await limiteNaVenda(tx, cliente, true), { disponivel: 86000, valores: { limite: 150000, devendo: 64000 } });
    assert.deepEqual(await limiteNaVenda(tx, cliente, false), { disponivel: 86000, valores: null });
    await definirLimite(tx, cliente, 50000, ctx);
    assert.equal((await limiteNaVenda(tx, cliente, false)).disponivel, 0);
    await definirLimite(tx, cliente, null, ctx);
    assert.deepEqual(await limiteNaVenda(tx, cliente, true), { disponivel: null, valores: { limite: null, devendo: 64000 } });
  });
  await acesso.comEmpresa(outra, async (tx) => {
    await assert.rejects(limiteNaVenda(tx, cliente, true), /Escolha o cliente/);
    await assert.rejects(definirLimite(tx, cliente, 100, outra), /Escolha o cliente/);
  });
});
