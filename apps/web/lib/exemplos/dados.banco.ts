// Integração: carregar e apagar dados de exemplo como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ErroDominio } from '@gestorcell/core';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { APARELHOS_EXEMPLO, apagarExemplos, carregarExemplos, CLIENTES_EXEMPLO, contarExemplos, PRODUTOS_EXEMPLO } from './dados.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco & { lojaId: string };
let outra: ContextoBanco;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId, lojaId: c.lojaId };
}

before(async () => {
  ctx = await empresa('Exemplos (teste web)');
  outra = await empresa('Exemplos outra (teste web)');
});
after(async () => { await sql.end(); });

const q = () => ({ empresaId: ctx.empresaId, usuarioId: ctx.usuarioId });

test('carrega exemplos sem gastar a numeração e recusa carregar duas vezes', async () => {
  await acesso.comEmpresa(ctx, (tx) => carregarExemplos(tx, q()));
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => contarExemplos(tx)), { aparelhos: APARELHOS_EXEMPLO.length, produtos: PRODUTOS_EXEMPLO.length, clientes: CLIENTES_EXEMPLO.length, vendasDeTeste: 0 });
  const [e] = await acesso.comEmpresa(ctx, (tx) => tx<{ numero: number }[]>`select numero from entrada where exemplo`);
  assert.equal(Number(e!.numero), 0);
  const saldos = await acesso.comEmpresa(ctx, (tx) => tx<{ saldo: number }[]>`select sum(quantidade)::int as saldo from produto_saldo`);
  assert.equal(saldos[0]!.saldo, PRODUTOS_EXEMPLO.reduce((s, p) => s + p.quantidade, 0));
  await assert.rejects(acesso.comEmpresa(ctx, (tx) => carregarExemplos(tx, q())), (x: unknown) => x instanceof ErroDominio && x.codigo === 'EXEMPLOS_JA_CARREGADOS');
  // a primeira entrada de verdade continua sendo a EN 000001
  const [r] = await acesso.comEmpresa(ctx, (tx) => tx<{ r: { numero: number } }[]>`select registrar_entrada(${tx.json({
    loja_id: ctx.lojaId, tipo: 'ajuste', data: '2026-11-20', custos_extras: 0, total: 1000,
    itens: [{ modelo_id: 'iphone-13-128-estelar', imei1: '356938035643809', condicao: 'seminovo', custo: 1000, custo_extra: 0 }],
  } as never)}) as r`);
  assert.equal(Number(r!.r.numero), 1);
  assert.deepEqual(await acesso.comEmpresa(outra, (tx) => contarExemplos(tx)), { aparelhos: 0, produtos: 0, clientes: 0, vendasDeTeste: 0 });
});

test('apaga só os exemplos (com fotos e histórico deles) e deixa os dados de verdade', async () => {
  const caminho = await acesso.comEmpresa(ctx, async (tx) => {
    const [item] = await tx<{ id: string }[]>`select id from item_serializado where exemplo and status = 'disponivel' limit 1`;
    const c = `${ctx.empresaId}/aparelho/${item!.id}/${randomUUID()}.jpg`;
    await tx`insert into aparelho_foto (empresa_id, item_id, caminho, tipo, tamanho) values (${ctx.empresaId}, ${item!.id}, ${c}, 'image/jpeg', 10)`;
    // o exemplo também mudou de situação (gera histórico)
    await tx`update item_serializado set status = 'reservado' where id = ${item!.id}`;
    return c;
  });
  const r = await acesso.comEmpresa(ctx, (tx) => apagarExemplos(tx));
  assert.deepEqual(r, { aparelhos: APARELHOS_EXEMPLO.length, produtos: PRODUTOS_EXEMPLO.length, fotos: [caminho] });
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => contarExemplos(tx)), { aparelhos: 0, produtos: 0, clientes: 0, vendasDeTeste: 0 });
  const restantes = await acesso.comEmpresa(ctx, (tx) => tx<{ imei1: string }[]>`select imei1 from item_serializado`);
  assert.deepEqual(restantes.map((x) => x.imei1), ['356938035643809']);
  const pessoas = await acesso.comEmpresa(ctx, (tx) => tx`select 1 from pessoa where exemplo`);
  assert.equal(pessoas.length, 0);
  // dá para carregar de novo depois de apagar
  await acesso.comEmpresa(ctx, (tx) => carregarExemplos(tx, q()));
  assert.equal((await acesso.comEmpresa(ctx, (tx) => contarExemplos(tx))).aparelhos, APARELHOS_EXEMPLO.length);
});
