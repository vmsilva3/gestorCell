// Integração: mapa da importação como o papel da aplicação.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { criarAcesso, type ContextoBanco } from '../db/acesso.ts';
import { criarCliente } from '../db/conexao.ts';
import { LIMITE_MODELOS_SALVOS, importarCrediario, importarProdutos, lerMapa, limparLinhasProdutos, limparMapa, salvarMapa } from './dados.ts';
import { conferirProdutos } from './produtos.ts';
import { conferirCrediario } from './crediario.ts';
import { ACEITE_TESTE } from '../db/aceite-teste.ts';

const sql = criarCliente(undefined, { max: 2 });
const acesso = criarAcesso(sql);
let ctx: ContextoBanco;
let outra: ContextoBanco;

async function empresa(nome: string) {
  const c = await acesso.criarEmpresa({ empresa: nome, loja: 'Loja 1', usuario: 'Dono', email: 'd@exemplo.com.br', authId: `auth|${randomUUID()}`, aceite: ACEITE_TESTE });
  return { empresaId: c.empresaId, usuarioId: c.usuarioId };
}

before(async () => {
  ctx = await empresa('Importação (teste web)');
  outra = await empresa('Importação outra (teste web)');
});
after(async () => { await sql.end(); });

test('limpa o mapa: campos conhecidos e só modelos do catálogo', async () => {
  const [m] = await sql<{ id: string }[]>`select id from modelo order by id limit 1`;
  const limpo = await acesso.comEmpresa(ctx, (tx) => limparMapa(tx, {
    colunas: { imei: 'imei 1', custo: 'valor', hack: 'x', cor: 42 },
    modelos: { 'texto bom': m!.id, 'texto ruim': 'nao-existe-no-catalogo', 'injecao': "x'; drop" },
  }));
  assert.deepEqual(limpo, { colunas: { imei: 'imei 1', custo: 'valor' }, modelos: { 'texto bom': m!.id } });
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => limparMapa(tx, 'lixo')), { colunas: {}, modelos: {} });
});

test('salva, junta modelos com os de antes e não aparece em outra loja', async () => {
  const ids = (await sql<{ id: string }[]>`select id from modelo order by id limit 2`).map((r) => r.id);
  await acesso.comEmpresa(ctx, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: { imei: 'imei' }, modelos: { a: ids[0]! } }, ctx.empresaId));
  await acesso.comEmpresa(ctx, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: { imei: 'imei 1', custo: 'valor' }, modelos: { b: ids[1]! } }, ctx.empresaId));
  const m = await acesso.comEmpresa(ctx, (tx) => lerMapa(tx, 'entrada_aparelhos'));
  assert.deepEqual(m, { colunas: { imei: 'imei 1', custo: 'valor' }, modelos: { a: ids[0], b: ids[1] } });
  assert.equal(await acesso.comEmpresa(outra, (tx) => lerMapa(tx, 'entrada_aparelhos')), null);
  assert.equal(await acesso.comEmpresa(ctx, (tx) => lerMapa(tx, 'produtos')), null);
});

test(`guarda no máximo ${LIMITE_MODELOS_SALVOS} textos de modelo, os desta importação primeiro`, async () => {
  const [m] = await sql<{ id: string }[]>`select id from modelo order by id limit 1`;
  const muitos = Object.fromEntries(Array.from({ length: LIMITE_MODELOS_SALVOS + 5 }, (_, i) => [`t${i}`, m!.id]));
  await acesso.comEmpresa(outra, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: {}, modelos: muitos }, outra.empresaId));
  const salvo = await acesso.comEmpresa(outra, (tx) => lerMapa(tx, 'entrada_aparelhos'));
  assert.equal(Object.keys(salvo!.modelos).length, LIMITE_MODELOS_SALVOS);
  await acesso.comEmpresa(outra, (tx) => salvarMapa(tx, 'entrada_aparelhos', { colunas: {}, modelos: { novo: m!.id } }, outra.empresaId));
  const depois = await acesso.comEmpresa(outra, (tx) => lerMapa(tx, 'entrada_aparelhos'));
  assert.equal(Object.keys(depois!.modelos).length, LIMITE_MODELOS_SALVOS);
  assert.equal(depois!.modelos.novo, m!.id);
});

// ---------------------------------------------------------------- acessórios

const linha = (origem: number, o: Partial<Record<'nome' | 'codigoBarras' | 'categoria' | 'quantidade' | 'custo' | 'preco' | 'estoqueMinimo', string>>) => ({
  origem, nome: '', codigoBarras: '', categoria: '', quantidade: '', custo: '', preco: '', estoqueMinimo: '', ...o,
});

test('importa acessórios: cria os novos, dá entrada nos que já existem e não mexe nos sem quantidade', async () => {
  const q = { empresaId: ctx.empresaId, usuarioId: ctx.usuarioId };
  const primeira = conferirProdutos([
    linha(2, { nome: 'Capinha iPhone 13', codigoBarras: '7891234567895', quantidade: '10', custo: '10,00', preco: '49,90', estoqueMinimo: '3' }),
    linha(3, { nome: 'Película 3D', quantidade: '20', custo: '2,50' }),
    linha(4, { nome: 'Cabo USB-C', preco: '29,90' }),
  ]);
  assert.deepEqual(primeira.problemas, []);
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => importarProdutos(tx, primeira.prontos, q)), { criados: 3, comEntrada: 0, semMudanca: 0 });

  const segunda = conferirProdutos([
    linha(2, { nome: 'Capinha (nome diferente)', codigoBarras: '7891234567895', quantidade: '5', custo: '13,00', preco: '99,00' }),
    linha(3, { nome: 'película 3d', quantidade: '5', custo: '2,50' }),
    linha(4, { nome: 'Cabo USB-C' }),
    linha(5, { nome: 'Fonte 20W', quantidade: '2', custo: '30,00' }),
  ]);
  assert.deepEqual(await acesso.comEmpresa(ctx, (tx) => importarProdutos(tx, segunda.prontos, q)), { criados: 1, comEntrada: 2, semMudanca: 1 });

  const produtos = await acesso.comEmpresa(ctx, (tx) => tx<{ nome: string; preco: number | null; saldo: number; custo: number }[]>`
    select p.nome, p.preco, p.custo_medio as custo, coalesce((select sum(quantidade) from produto_saldo s where s.produto_id = p.id), 0)::int as saldo
      from produto p order by p.nome`);
  assert.deepEqual([...produtos], [
    { nome: 'Cabo USB-C', preco: 2990, custo: 0, saldo: 0 },
    // nome e preço do cadastro ficam; saldo soma e custo médio pondera (10 × 10,00 + 5 × 13,00) / 15
    { nome: 'Capinha iPhone 13', preco: 4990, custo: 1100, saldo: 15 },
    { nome: 'Fonte 20W', preco: null, custo: 3000, saldo: 2 },
    { nome: 'Película 3D', preco: null, custo: 250, saldo: 25 },
  ]);
  const daOutra = await acesso.comEmpresa(outra, (tx) => tx`select 1 from produto`);
  assert.equal(daOutra.length, 0);
});

test('importação de acessórios é tudo ou nada: erro numa linha desfaz as outras e diz a linha', async () => {
  const q = { empresaId: outra.empresaId, usuarioId: outra.usuarioId };
  // o servidor sempre confere antes (conferirProdutos barra repetidos); aqui o lote vem montado à mão
  // para provar que um erro no meio desfaz o que já tinha sido gravado e aponta a linha
  const [a] = conferirProdutos([linha(2, { nome: 'Novo A', codigoBarras: 'LOTE-1', quantidade: '1', custo: '1,00' })]).prontos;
  const [b] = conferirProdutos([linha(9, { nome: 'Novo B', codigoBarras: 'LOTE-1' })]).prontos;
  const lote = [a!, b!];
  await assert.rejects(acesso.comEmpresa(outra, (tx) => importarProdutos(tx, lote, q)), (e: unknown) => e instanceof Error && /^Linha 9: /.test(e.message));
  const nomes = await acesso.comEmpresa(outra, (tx) => tx<{ nome: string }[]>`select nome from produto order by nome`);
  assert.deepEqual(nomes.map((n) => n.nome), []);
});

test('linhas do navegador viram texto curto', () => {
  const l = limparLinhasProdutos([{ origem: 3, nome: 'x'.repeat(500), quantidade: 7, custo: { a: 1 } }, 'lixo']);
  assert.equal(l[0]!.nome.length, 200);
  assert.equal(l[0]!.quantidade, '7');
  assert.equal(l[0]!.custo, '');
  assert.equal(l[1]!.origem, 3);
  assert.deepEqual(limparLinhasProdutos('nada'), []);
});

test('importa crediário: cliente achado pelo WhatsApp ou cadastrado, parcelas a receber e sem duplicar na segunda vez', async () => {
  const q = { empresaId: ctx.empresaId, usuarioId: ctx.usuarioId };
  await acesso.comEmpresa(ctx, (tx) => tx`insert into pessoa (empresa_id, nome, whatsapp, eh_cliente) values (${ctx.empresaId}, 'Maria Antiga', '11987650000', true)`);
  const { prontos, problemas } = conferirCrediario([
    { origem: 2, nome: 'Maria Antiga', whatsapp: '(11) 98765-0000', documento: '', descricao: 'iPhone 11', parcela: '2/3', vencimento: '10/11/2026', valor: '300,00' },
    { origem: 3, nome: 'Maria Antiga', whatsapp: '(11) 98765-0000', documento: '', descricao: 'iPhone 11', parcela: '3/3', vencimento: '10/12/2026', valor: '300,00' },
    { origem: 4, nome: 'Carlos Novo', whatsapp: '', documento: '', descricao: '', parcela: '7', vencimento: '05/01/2027', valor: '150.5' },
  ], '2026-11-30');
  assert.deepEqual(problemas, []);
  const r = await acesso.comEmpresa(ctx, (tx) => importarCrediario(tx, prontos, q));
  assert.deepEqual(r, { parcelas: 3, total: 75050, jaImportadas: 0, clientesNovos: 1, clientesExistentes: 1 });
  const linhas = await acesso.comEmpresa(ctx, (tx) => tx<{ nome: string; valor: number; crediario: boolean; origem: string }[]>`
    select p.nome, l.valor::int as valor, l.crediario, l.origem from lancamento l join pessoa p on p.id = l.pessoa_id
     where l.origem = 'migracao' order by l.vencimento`);
  assert.deepEqual(linhas.map((l) => [l.nome, l.valor, l.crediario]), [['Maria Antiga', 30000, true], ['Maria Antiga', 30000, true], ['Carlos Novo', 15050, true]]);
  const de_novo = await acesso.comEmpresa(ctx, (tx) => importarCrediario(tx, prontos, q));
  assert.equal(de_novo.parcelas, 0);
  assert.equal(de_novo.jaImportadas, 3);
});
